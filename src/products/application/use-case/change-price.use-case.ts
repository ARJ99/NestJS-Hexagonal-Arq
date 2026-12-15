import { Injectable } from '@nestjs/common';
import { Product } from '../../domain/entities/product.js';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error.js';
import { ProductRepository } from '../../domain/repositories/product.repository.js';

export interface ChangePriceCommand {
  productId: string;
  newPrice: number;
}

@Injectable()
export class ChangePriceUseCase {
  constructor(private readonly products: ProductRepository) {}

  async execute(command: ChangePriceCommand): Promise<Product> {
    const product = await this.products.findById(command.productId);
    if (!product) {
      throw new ProductNotFoundError(command.productId);
    }

    product.changePrice(command.newPrice); // the domain enforces the Price Floor here
    await this.products.save(product);
    return product;
  }
}
