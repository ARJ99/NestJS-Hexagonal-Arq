import { Injectable } from '@nestjs/common';
import { Quantity } from '../../../shared/domain/value-objects/quantity.js';
import { Order } from '../../domain/entities/order.js';
import { OrderNotFoundError } from '../../domain/errors/order-not-found.error.js';
import { OrderRepository } from '../../domain/repositories/order.repository.js';
import { ProductNotFoundError } from '../../../products/domain/errors/product-not-found.error.js';
import { ProductRepository } from '../../../products/domain/repositories/product.repository.js';

export interface AddOrderLineCommand {
  orderId: string;
  productId: string;
  quantity: number;
}

@Injectable()
export class AddOrderLineUseCase {
  constructor(
    private readonly orders: OrderRepository,
    // The port owned by the products module: orders only read products.
    private readonly products: ProductRepository,
  ) {}

  async execute(command: AddOrderLineCommand): Promise<Order> {
    const quantity = new Quantity(command.quantity);

    const order = await this.orders.findById(command.orderId);
    if (!order) {
      throw new OrderNotFoundError(command.orderId);
    }

    const product = await this.products.findById(command.productId);
    if (!product) {
      throw new ProductNotFoundError(command.productId);
    }

    // Snapshot the product's current Sale Price onto the line.
    order.addLine(
      {
        productId: product.id,
        productName: product.name,
        unitPrice: product.salePrice,
      },
      quantity,
    );
    await this.orders.save(order);
    return order;
  }
}
