import { Prisma, UserRole } from "../../../app/generated/prisma/client";
import { ApiError } from "../auth/http";
import { prisma } from "../prisma";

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
