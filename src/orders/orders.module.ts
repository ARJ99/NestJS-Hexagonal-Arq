import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type { PersistenceDriver } from '../shared/infrastructure/config/env.validation.js';
import { PrismaModule } from '../shared/infrastructure/prisma/prisma.module.js';
import { PrismaService } from '../shared/infrastructure/prisma/prisma.service.js';
import { AddOrderLineUseCase } from './application/use-case/add-order-line.use-case.js';
import { CancelOrderUseCase } from './application/use-case/cancel-order.use-case.js';
import { CreateOrderUseCase } from './application/use-case/create-order.use-case.js';
import { GetOrderUseCase } from './application/use-case/get-order.use-case.js';
import { ListOrdersUseCase } from './application/use-case/list-orders.use-case.js';
import { PlaceOrderUseCase } from './application/use-case/place-order.use-case.js';
import { RemoveOrderLineUseCase } from './application/use-case/remove-order-line.use-case.js';
import { OrderRepository } from './domain/repositories/order.repository.js';
import { OrdersController } from './infrastructure/adapters/primary/http/orders.controller.js';
import { InMemoryOrderRepository } from './infrastructure/adapters/secondary/in-memory-order.repository.js';
import { PrismaOrderRepository } from './infrastructure/adapters/secondary/prisma/prisma-order.repository.js';
import { ProductsModule } from '../products/products.module.js';

@Module({
  // ProductsModule exports the ProductRepository port: AddOrderLineUseCase
  // reads products through that port, never through products' infrastructure.
  imports: [ConfigModule, PrismaModule, ProductsModule],
  controllers: [OrdersController],
  providers: [
    {
      provide: OrderRepository,
      inject: [ConfigService, PrismaService],
      useFactory: (
        config: ConfigService,
        prisma: PrismaService,
      ): OrderRepository =>
        config.get<PersistenceDriver>('PERSISTENCE_DRIVER') === 'memory'
          ? new InMemoryOrderRepository()
          : new PrismaOrderRepository(prisma.client),
    },
    CreateOrderUseCase,
    AddOrderLineUseCase,
    RemoveOrderLineUseCase,
    PlaceOrderUseCase,
    CancelOrderUseCase,
    GetOrderUseCase,
    ListOrdersUseCase,
  ],
})
export class OrdersModule {}
