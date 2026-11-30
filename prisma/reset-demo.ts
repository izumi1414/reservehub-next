import "dotenv/config";
import { PrismaClient, ReservationStatus, UserRole } from "../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../src/lib/auth/password";
import { JST_OFFSET_MS, addDays, toJstInstant } from "../src/lib/availability/time";

// 公開デモ用の固定アカウント。READMEに記載する前提のため、秘密情報は置かない。
const DEMO_ADMIN = { name: "デモ管理者", email: "demo-admin@example.com", password: "DemoAdmin123" };
const DEMO_USER = { name: "デモ一般ユーザー", email: "demo-user@example.com", password: "DemoUser123" };

const DEMO_ROOMS = [
  { name: "会議室A", description: "少人数の打ち合わせ向けの会議室です。", capacity: 4 },
  { name: "会議室B", description: "プロジェクターを備えた中規模の会議室です。", capacity: 8 },
  { name: "大会議室", description: "セミナーや全体会議に使える大会議室です。", capacity: 20 },
];

// 昨日から13日先まで、毎日9:00〜18:00(JST)を利用可能にする。
const AVAILABILITY_FROM_OFFSET = -1;
const AVAILABILITY_TO_OFFSET = 13;

function todayKeyInJst(): string {
  return new Date(Date.now() + JST_OFFSET_MS).toISOString().slice(0, 10);
}

function at(today: string, dayOffset: number, time: string): Date {
  return new Date(toJstInstant(addDays(today, dayOffset), time));
}

async function main(): Promise<void> {
  // 全データを入れ替えるため、明示的に許可された環境以外では実行しない。
  if (process.env.DEMO_RESET_ENABLED !== "true") {
    throw new Error("DEMO_RESET_ENABLED=true を設定した環境でのみ実行できます。");
  }
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("環境変数 DATABASE_URL を設定してください。");
  }

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    const initialAdmins = await prisma.user.findMany({
      where: { isInitialAdmin: true, deletedAt: null },
      select: { id: true, email: true },
    });
    if (initialAdmins.length === 0) {
      throw new Error("初期管理者が存在しません。先に npm run db:seed を実行してください。");
    }
    const demoEmails = [DEMO_ADMIN.email, DEMO_USER.email];
    if (initialAdmins.some((admin) => demoEmails.includes(admin.email))) {
      throw new Error("初期管理者のメールアドレスがデモアカウントと重複しています。");
    }

    const [adminHash, userHash] = await Promise.all([
      hashPassword(DEMO_ADMIN.password),
      hashPassword(DEMO_USER.password),
    ]);
    const today = todayKeyInJst();
    const keepUserIds = initialAdmins.map((admin) => admin.id);

    await prisma.$transaction(
      async (tx) => {
        await tx.session.deleteMany({ where: { userId: { notIn: keepUserIds } } });
        await tx.reservation.deleteMany();
        await tx.roomAvailability.deleteMany();
        await tx.room.deleteMany();
        await tx.user.deleteMany({ where: { id: { notIn: keepUserIds } } });

        const admin = await tx.user.create({
          data: { name: DEMO_ADMIN.name, email: DEMO_ADMIN.email, passwordHash: adminHash, role: UserRole.ADMIN },
        });
        const user = await tx.user.create({
          data: { name: DEMO_USER.name, email: DEMO_USER.email, passwordHash: userHash, role: UserRole.USER },
        });

        const [roomA, roomB, hall] = await Promise.all(DEMO_ROOMS.map((room) => tx.room.create({ data: room })));

        const availabilities = [];
        for (let offset = AVAILABILITY_FROM_OFFSET; offset <= AVAILABILITY_TO_OFFSET; offset += 1) {
          for (const room of [roomA, roomB, hall]) {
            availabilities.push({
              roomId: room.id,
              startAt: at(today, offset, "09:00"),
              endAt: at(today, offset, "18:00"),
            });
          }
        }
        await tx.roomAvailability.createMany({ data: availabilities });

        await tx.reservation.createMany({
          data: [
            {
              userId: user.id,
              roomId: roomA.id,
              startAt: at(today, -1, "10:00"),
              endAt: at(today, -1, "11:00"),
              status: ReservationStatus.COMPLETED,
            },
            {
              userId: user.id,
              roomId: roomA.id,
              startAt: at(today, 1, "10:00"),
              endAt: at(today, 1, "11:00"),
              status: ReservationStatus.RESERVED,
            },
            {
              userId: user.id,
              roomId: roomB.id,
              startAt: at(today, 2, "10:00"),
              endAt: at(today, 2, "11:00"),
              status: ReservationStatus.CANCELED,
            },
            {
              userId: user.id,
              roomId: hall.id,
              startAt: at(today, 3, "14:00"),
              endAt: at(today, 3, "16:00"),
              status: ReservationStatus.RESERVED,
            },
            {
              userId: admin.id,
              roomId: roomB.id,
              startAt: at(today, 1, "13:00"),
              endAt: at(today, 1, "14:00"),
              status: ReservationStatus.RESERVED,
            },
          ],
        });
      },
      { timeout: 60_000 },
    );

    console.info("デモデータを初期化しました。");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "原因を特定できないエラーが発生しました。";
  console.error(`デモデータの初期化に失敗しました: ${message}`);
  process.exitCode = 1;
});
