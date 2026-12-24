import { Injectable } from '@nestjs/common';
import { Order } from '../../domain/entities/order.js';
import { OrderNotFoundError } from '../../domain/errors/order-not-found.error.js';
import { OrderRepository } from '../../domain/repositories/order.repository.js';

export interface RemoveOrderLineCommand {
  orderId: string;
  productId: string;
}

@Injectable()
export class RemoveOrderLineUseCase {
  constructor(private readonly orders: OrderRepository) {}

  async execute(command: RemoveOrderLineCommand): Promise<Order> {
    const order = await this.orders.findById(command.orderId);
    if (!order) {
      throw new OrderNotFoundError(command.orderId);
    }

    order.removeLine(command.productId); // no-op if that line is not on the order
    await this.orders.save(order);
    return order;
  }
}
