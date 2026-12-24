import { existsSync, readFileSync } from 'node:fs';
import { PrismaNeon } from '@prisma/adapter-neon';
import { config, parse } from 'dotenv';
import { PrismaClient } from '../../src/generated/prisma/client.js';

config({ path: ['.env.local', '.env'] });

/**
 * Test connection string resolution, safest first:
 *   1. TEST_DATABASE_URL in the process environment / .env.local
 *   2. TEST_DATABASE_URL in .env.test.local
 *   3. DATABASE_URL in .env.test.local (written by `neon env pull --branch test`)
 *
 * DATABASE_URL from .env.local (the production branch) is never used as a
 * fallback: the tests truncate tables and must only ever touch the test branch.
 */
export function testDatabaseUrl(): string {
  const testFile = existsSync('.env.test.local')
    ? parse(readFileSync('.env.test.local'))
    : {};

  const url =
    process.env.TEST_DATABASE_URL ??
    testFile.TEST_DATABASE_URL ??
    testFile.DATABASE_URL;

  if (!url) {
    throw new Error(
      'No test database configured. Run `neon env pull --branch test --file .env.test.local` (or set TEST_DATABASE_URL). See README, "Testing".',
    );
  }
  return url;
}

export function createTestPrismaClient(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaNeon({ connectionString: testDatabaseUrl() }),
  });
}

export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "order_lines", "orders", "products" RESTART IDENTITY CASCADE',
  );
}
