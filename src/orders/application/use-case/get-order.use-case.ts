import { Injectable } from '@nestjs/common';
import { Order } from '../../domain/entities/order.js';
import { OrderNotFoundError } from '../../domain/errors/order-not-found.error.js';
import { OrderRepository } from '../../domain/repositories/order.repository.js';

@Injectable()
export class GetOrderUseCase {
  constructor(private readonly orders: OrderRepository) {}

  async execute(id: string): Promise<Order> {
    const order = await this.orders.findById(id);
    if (!order) {
      throw new OrderNotFoundError(id);
    }
    return order;
  }
}
