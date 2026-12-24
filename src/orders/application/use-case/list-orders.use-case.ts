import { Injectable } from '@nestjs/common';
import { Order } from '../../domain/entities/order.js';
import { OrderRepository } from '../../domain/repositories/order.repository.js';

@Injectable()
export class ListOrdersUseCase {
  constructor(private readonly orders: OrderRepository) {}

  async execute(): Promise<Order[]> {
    return this.orders.findAll();
  }
}
