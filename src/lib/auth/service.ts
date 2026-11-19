import { Prisma, UserRole } from "../../../app/generated/prisma/client";
import { prisma } from "../prisma";
import { hashPassword, verifyPassword } from "./password";
import { createSession } from "./session";
import type { LoginInput, SignupInput } from "./validation";

const DUMMY_PASSWORD_HASH = "$2b$12$aN.9VBEcW3M1fUsyVxZYNO58uIktLgtMkBoqXlhTFU5NThUkOrZDS";

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
} satisfies Prisma.UserSelect;

export async function registerUser(input: SignupInput) {
  const passwordHash = await hashPassword(input.password);
  return prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      role: UserRole.USER,
    },
    select: publicUserSelect,
  });
}

export async function loginUser(input: LoginInput) {
  return prisma.$transaction(async (tx) => {
    const lockedUsers = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT id
      FROM users
      WHERE email = ${input.email} AND deleted_at IS NULL
      FOR SHARE
    `;
    const lockedUser = lockedUsers[0];
    if (!lockedUser) {
      await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
      return null;
    }

    const user = await tx.user.findUnique({
      where: { id: lockedUser.id },
      select: { ...publicUserSelect, passwordHash: true, deletedAt: true },
    });
    if (!user || user.deletedAt || !(await verifyPassword(input.password, user.passwordHash))) {
      return null;
    }

    const session = await createSession(tx, user.id);
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      session,
    };
  });
}
