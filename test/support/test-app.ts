import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import {
  createTestPrismaClient,
  resetDatabase,
  testDatabaseUrl,
} from './test-database.js';

export interface TestApp {
  app: INestApplication;
  prisma: PrismaClient;
}

/**
 * Boots the real AppModule against the test branch, with the Prisma
 * adapters selected and DATABASE_URL pointing at TEST_DATABASE_URL.
 */
export async function createTestApp(): Promise<TestApp> {
  testDatabaseUrl(); // fail early with a clear message if the branch is not configured
  process.env.DATABASE_URL = testDatabaseUrl();
  process.env.PERSISTENCE_DRIVER = 'prisma';

  // Dynamic import: ConfigModule.forRoot() runs when app.module.ts is
  // evaluated, so it must happen after the env vars above are set.
  const { AppModule } = await import('../../src/app.module.js');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();

  return { app, prisma: createTestPrismaClient() };
}

export async function closeTestApp({ app, prisma }: TestApp): Promise<void> {
  await app.close();
  await prisma.$disconnect();
}

export { resetDatabase };
