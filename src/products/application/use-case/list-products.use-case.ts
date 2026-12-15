import { Injectable } from '@nestjs/common';
import { Product } from '../../domain/entities/product.js';
import { ProductRepository } from '../../domain/repositories/product.repository.js';

@Injectable()
export class ListProductsUseCase {
  constructor(private readonly products: ProductRepository) {}

  async execute(): Promise<Product[]> {
    return this.products.findAll();
  }
}
