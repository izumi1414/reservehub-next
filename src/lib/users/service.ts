import { Prisma, ReservationStatus, UserRole } from "../../../app/generated/prisma/client";
import { ApiError } from "../auth/http";
import { hashPassword, verifyPassword } from "../auth/password";
import { revokeOtherUserSessions, revokeUserSessions } from "../auth/session";
import { prisma } from "../prisma";
import type { ChangePasswordInput, UpdateProfileInput } from "./validation";

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type UserRecord = Prisma.UserGetPayload<{ select: typeof userSelect }>;

export type UserView = Omit<UserRecord, "id" | "createdAt"> & { id: string; createdAt: string };

function toUserView(user: UserRecord): UserView {
  return { ...user, id: user.id.toString(), createdAt: user.createdAt.toISOString() };
}

export async function listUsers(options: { role?: UserRole }): Promise<UserView[]> {
  const users = await prisma.user.findMany({
    where: { deletedAt: null, ...(options.role ? { role: options.role } : {}) },
    select: userSelect,
    orderBy: { id: "asc" },
  });
  return users.map(toUserView);
}

export async function getOwnProfile(userId: bigint): Promise<UserView> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: userSelect,
  });
  if (!user) {
    throw new ApiError(404, "NOT_FOUND", "ユーザーが見つかりません。");
  }
  return toUserView(user);
}

export async function updateOwnProfile(userId: bigint, input: UpdateProfileInput): Promise<UserView> {
  return prisma.$transaction(async (tx) => {
    const current = await tx.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { email: true, passwordHash: true },
    });
    if (!current) {
      throw new ApiError(404, "NOT_FOUND", "ユーザーが見つかりません。");
    }

    if (input.email !== current.email) {
      // メールアドレス変更は本人確認のため現在のパスワードを必須にする。
      if (!input.currentPassword || !(await verifyPassword(input.currentPassword, current.passwordHash))) {
        throw new ApiError(403, "INVALID_CURRENT_PASSWORD", "現在のパスワードが正しくありません。");
      }
      // 論理削除済みユーザーもメールアドレスを保持しているため、ユニーク制約と同じ範囲で確認する。
      const duplicated = await tx.user.findFirst({
        where: { email: input.email, id: { not: userId } },
        select: { id: true },
      });
      if (duplicated) {
        throw new ApiError(409, "EMAIL_ALREADY_EXISTS", "このメールアドレスは既に登録されています。");
      }
    }

    const user = await tx.user.update({
      where: { id: userId },
      data: { name: input.name, email: input.email },
      select: userSelect,
    });
    return toUserView(user);
  });
}

export async function changeOwnPassword(
  userId: bigint,
  currentToken: string,
  input: ChangePasswordInput,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const current = await tx.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { passwordHash: true },
    });
    if (!current) {
      throw new ApiError(404, "NOT_FOUND", "ユーザーが見つかりません。");
    }
    if (!(await verifyPassword(input.currentPassword, current.passwordHash))) {
      throw new ApiError(403, "INVALID_CURRENT_PASSWORD", "現在のパスワードが正しくありません。");
    }

    const passwordHash = await hashPassword(input.newPassword);
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    // 他端末のセッションを無効化し、現在のセッションは維持する。
    await revokeOtherUserSessions(tx, userId, currentToken);
  });
}

export async function deleteOwnAccount(userId: bigint): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // updateUserRole と同じく管理者行を先にロックし、同時削除で管理者が0人になるのを防ぐ。
    const admins = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT id
      FROM users
      WHERE role = 'ADMIN' AND deleted_at IS NULL
      ORDER BY id
      FOR UPDATE
    `;

    const target = await tx.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { role: true },
    });
    if (!target) {
      throw new ApiError(404, "NOT_FOUND", "ユーザーが見つかりません。");
    }
    if (target.role === UserRole.ADMIN && admins.length <= 1) {
      throw new ApiError(409, "LAST_ADMIN", "最後の管理者は削除できません。");
    }

    const futureReservation = await tx.reservation.findFirst({
      where: { userId, status: ReservationStatus.RESERVED, endAt: { gt: new Date() } },
      select: { id: true },
    });
    if (futureReservation) {
      throw new ApiError(409, "HAS_FUTURE_RESERVATIONS", "これから予定されている予約があるため削除できません。");
    }

    await tx.user.update({ where: { id: userId }, data: { deletedAt: new Date() } });
    await revokeUserSessions(tx, userId);
  });
}

export async function updateUserRole(actorId: bigint, userId: bigint, role: UserRole): Promise<UserView> {
  return prisma.$transaction(async (tx) => {
    // 管理者の行を常に先にロックする（順序を固定）。これにより、同時の降格が両方とも「管理者が2人」と判定されるのを防ぐ。
    const admins = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT id
      FROM users
      WHERE role = 'ADMIN' AND deleted_at IS NULL
      ORDER BY id
      FOR UPDATE
    `;

    const target = await tx.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { role: true },
    });
    if (!target) {
      throw new ApiError(404, "NOT_FOUND", "ユーザーが見つかりません。");
    }

    if (role === UserRole.USER && actorId === userId) {
      throw new ApiError(409, "SELF_DEMOTION_FORBIDDEN", "自分自身の管理者権限は変更できません。");
    }
    if (role === UserRole.USER && target.role === UserRole.ADMIN && admins.length <= 1) {
      throw new ApiError(409, "LAST_ADMIN", "最後の管理者の権限は変更できません。");
    }

    if (target.role !== role) {
      await tx.user.update({ where: { id: userId }, data: { role } });
    }
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: userSelect });
    return toUserView(user);
  });
}
