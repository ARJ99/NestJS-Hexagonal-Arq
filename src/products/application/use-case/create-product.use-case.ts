import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Money } from '../../../shared/domain/value-objects/money.js';
import { Product } from '../../domain/entities/product.js';
import { SkuAlreadyExistsError } from '../../domain/errors/sku-already-exists.error.js';
import { ProductRepository } from '../../domain/repositories/product.repository.js';
import { Sku } from '../../domain/value-objects/sku.js';

export interface CreateProductCommand {
  name: string;
  sku: string;
  costPriceCents: number;
  salePriceCents: number;
}

@Injectable()
export class CreateProductUseCase {
  constructor(private readonly products: ProductRepository) {}

  async execute(command: CreateProductCommand): Promise<Product> {
    const sku = new Sku(command.sku); // the Sku value object enforces the format

    const existing = await this.products.findBySku(sku);
    if (existing) {
      throw new SkuAlreadyExistsError(sku.value);
    }

    const product = new Product({
      id: randomUUID(), // identity is assigned here — the domain never generates ids
      sku,
      name: command.name,
      costPrice: Money.fromCents(command.costPriceCents),
      salePrice: Money.fromCents(command.salePriceCents),
    });
    await this.products.save(product);
    return product;
  }
}
