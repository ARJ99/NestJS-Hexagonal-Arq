import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ChangePriceUseCase } from './application/use-case/change-price.use-case.js';
import { CreateProductUseCase } from './application/use-case/create-product.use-case.js';
import { DeleteProductUseCase } from './application/use-case/delete-product.use-case.js';
import { GetProductUseCase } from './application/use-case/get-product.use-case.js';
import { ListProductsUseCase } from './application/use-case/list-products.use-case.js';
import { ProductRepository } from './domain/repositories/product.repository.js';
import { ProductsController } from './infrastructure/adapters/primary/http/products.controller.js';
import { InMemoryProductRepository } from './infrastructure/adapters/secondary/in-memory-product.repository.js';
import { PrismaProductRepository } from './infrastructure/adapters/secondary/prisma/prisma-product.repository.js';
import type { PersistenceDriver } from '../shared/infrastructure/config/env.validation.js';
import { PrismaModule } from '../shared/infrastructure/prisma/prisma.module.js';
import { PrismaService } from '../shared/infrastructure/prisma/prisma.service.js';

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [ProductsController],
  providers: [
    // The port-to-adapter binding: the only place that names both sides.
    // Swap PERSISTENCE_DRIVER between "prisma" and "memory" — nothing else changes.
    {
      provide: ProductRepository,
      inject: [ConfigService, PrismaService],
      useFactory: (
        config: ConfigService,
        prisma: PrismaService,
      ): ProductRepository =>
        config.get<PersistenceDriver>('PERSISTENCE_DRIVER') === 'memory'
          ? new InMemoryProductRepository()
          : new PrismaProductRepository(prisma.client),
    },
    CreateProductUseCase,
    GetProductUseCase,
    ListProductsUseCase,
    ChangePriceUseCase,
    DeleteProductUseCase,
  ],
  // Orders needs to look products up (price snapshot) through the port.
  exports: [ProductRepository],
})
export class ProductsModule {}
