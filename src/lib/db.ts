// Prisma client singleton.
// FROZEN FILE — see CONTRACT-CHANGES.md. Later tasks may not edit this file.
//
// Prisma 7 requires an explicit driver adapter at runtime. The CLI (migrate,
// studio) reads its URL from prisma.config.ts, but PrismaClient does not —
// without the adapter below every query throws
// "A driver adapter is required to connect to your database".
// Swapping to Postgres later means swapping this adapter only; no call site
// in the codebase changes.
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createClient(): PrismaClient {
  const url = process.env.DATABASE_URL ?? 'file:./dev.db';
  const adapter = new PrismaBetterSqlite3({ url });
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = db;
}
