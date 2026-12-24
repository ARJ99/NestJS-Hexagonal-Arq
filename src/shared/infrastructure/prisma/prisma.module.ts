import { Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/**
 * Shares one Prisma connection across the feature modules that need it.
 * Both feature modules import this module; nothing in domain/ or
 * application/ ever sees the PrismaService token.
 */
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
