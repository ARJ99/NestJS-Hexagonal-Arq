import { Order } from '../entities/order.js';

/**
 * The driven port for orders. Saving an Order saves the whole aggregate:
 * its own fields and all of its Order Lines together.
 */
export abstract class OrderRepository {
  abstract findById(id: string): Promise<Order | null>;
  abstract findAll(): Promise<Order[]>;
  abstract save(order: Order): Promise<void>;
}
