import { Injectable } from '@nestjs/common';
import { Order } from '../../domain/entities/order.js';
import { OrderNotFoundError } from '../../domain/errors/order-not-found.error.js';
import { OrderRepository } from '../../domain/repositories/order.repository.js';

@Injectable()
export class PlaceOrderUseCase {
  constructor(private readonly orders: OrderRepository) {}

  async execute(orderId: string): Promise<Order> {
    const order = await this.orders.findById(orderId);
    if (!order) {
      throw new OrderNotFoundError(orderId);
    }

    order.place(); // the domain refuses an empty or non-Draft order
    await this.orders.save(order);
    return order;
  }
}
