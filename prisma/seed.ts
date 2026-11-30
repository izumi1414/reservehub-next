import "dotenv/config";
import { Prisma, PrismaClient, UserRole } from "../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword, validatePassword } from "../src/lib/auth/password";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`環境変数 ${name} を設定してください。`);
  }
  return value;
}

async function markInitialAdmin(prisma: PrismaClient, email: string): Promise<void> {
  await prisma.user.updateMany({
    where: { email, role: UserRole.ADMIN, deletedAt: null },
    data: { isInitialAdmin: true },
  });
}

async function main(): Promise<void> {
  const name = requiredEnv("INITIAL_ADMIN_NAME");
  const email = requiredEnv("INITIAL_ADMIN_EMAIL").toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  if (!password) {
    throw new Error("環境変数 INITIAL_ADMIN_PASSWORD を設定してください。");
  }
  const connectionString = requiredEnv("DATABASE_URL");

  if (name.length > 100) {
    throw new Error("初期管理者名は100文字以内にしてください。");
  }
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("初期管理者メールアドレスの形式を確認してください。");
  }
  validatePassword(password);

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    const existing = await prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: { role: true },
    });

    if (existing) {
      if (existing.role !== UserRole.ADMIN) {
        throw new Error(
          "指定したメールアドレスは一般ユーザーに使用されています。初期管理者用の別のメールアドレスを指定してください。",
        );
      }

      await markInitialAdmin(prisma, email);
      console.info("初期管理者は既に存在するため、既存データの変更は保護フラグの設定のみです。");
      return;
    }

    const passwordHash = await hashPassword(password);

    try {
      await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: UserRole.ADMIN,
          isInitialAdmin: true,
        },
      });
      console.info("初期管理者を作成しました。");
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
        throw error;
      }

      const createdByAnotherSeed = await prisma.user.findFirst({
        where: { email, deletedAt: null },
        select: { role: true },
      });
      if (createdByAnotherSeed?.role === UserRole.ADMIN) {
        await markInitialAdmin(prisma, email);
        console.info("初期管理者は既に存在するため、既存データの変更は保護フラグの設定のみです。");
        return;
      }
      if (createdByAnotherSeed) {
        throw new Error(
          "指定したメールアドレスは一般ユーザーに使用されています。初期管理者用の別のメールアドレスを指定してください。",
        );
      }

      throw error;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "原因を特定できないエラーが発生しました。";
  console.error(`初期管理者シードに失敗しました: ${message}`);
  process.exitCode = 1;
});
