import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Order, OrderStatus } from '../../domain/entities/order.js';
import { OrderRepository } from '../../domain/repositories/order.repository.js';

export interface CreateOrderCommand {
  customerName: string;
}

@Injectable()
export class CreateOrderUseCase {
  constructor(private readonly orders: OrderRepository) {}

  async execute(command: CreateOrderCommand): Promise<Order> {
    const order = new Order({
      id: randomUUID(),
      customerName: command.customerName,
      status: OrderStatus.Draft,
      lines: [],
    });
    await this.orders.save(order);
    return order;
  }
}
