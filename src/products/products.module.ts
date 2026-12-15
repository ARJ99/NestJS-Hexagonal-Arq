import { Module } from '@nestjs/common';
import { ChangePriceUseCase } from './application/use-case/change-price.use-case.js';
import { CreateProductUseCase } from './application/use-case/create-product.use-case.js';
import { DeleteProductUseCase } from './application/use-case/delete-product.use-case.js';
import { GetProductUseCase } from './application/use-case/get-product.use-case.js';
import { ListProductsUseCase } from './application/use-case/list-products.use-case.js';
import { ProductRepository } from './domain/repositories/product.repository.js';
import { InMemoryProductRepository } from './infrastructure/adapters/secondary/in-memory-product.repository.js';
import { ProductsController } from './presentation/controllers/products.controller.js';

@Module({
  controllers: [ProductsController],
  providers: [
    // The port-to-adapter binding: the one line to change when a real
    // database arrives. Everything else in this module stays identical.
    { provide: ProductRepository, useClass: InMemoryProductRepository },
    CreateProductUseCase,
    GetProductUseCase,
    ListProductsUseCase,
    ChangePriceUseCase,
    DeleteProductUseCase,
  ],
})
export class ProductsModule {}
