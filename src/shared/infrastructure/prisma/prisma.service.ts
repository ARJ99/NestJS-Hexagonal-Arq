import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '../../../generated/prisma/client.js';

/**
 * Owns the single Prisma client for the whole app.
 *
 * The client is built lazily on first use: when PERSISTENCE_DRIVER=memory
 * this service is never touched, so the app still boots without DATABASE_URL.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  #client: PrismaClient | undefined;

  constructor(private readonly config: ConfigService) {}

  get client(): PrismaClient {
    if (!this.#client) {
      const connectionString = this.config.get<string>('DATABASE_URL');
      if (!connectionString) {
        throw new Error(
          'DATABASE_URL is required when PERSISTENCE_DRIVER is "prisma".',
        );
      }
      const adapter = new PrismaNeon({ connectionString });
      this.#client = new PrismaClient({ adapter });
    }
    return this.#client;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.#client) {
      await this.#client.$disconnect();
    }
  }
}
