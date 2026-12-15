import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Product } from '../../domain/entities/product.js';
import { ProductRepository } from '../../domain/repositories/product.repository.js';

export interface CreateProductCommand {
  name: string;
  costPrice: number;
  salePrice: number;
}

@Injectable()
export class CreateProductUseCase {
  constructor(private readonly products: ProductRepository) {}

  async execute(command: CreateProductCommand): Promise<Product> {
    const product = new Product({
      id: randomUUID(), // identity is assigned here — the domain never generates ids
      name: command.name,
      costPrice: command.costPrice,
      salePrice: command.salePrice,
    });
    await this.products.save(product);
    return product;
  }
}
