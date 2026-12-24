import { Order } from '../../../domain/entities/order.js';
import { OrderRepository } from '../../../domain/repositories/order.repository.js';

/**
 * The zero-setup adapter for orders: a Map, no database.
 * Selected when PERSISTENCE_DRIVER=memory.
 */
export class InMemoryOrderRepository extends OrderRepository {
  readonly #orders = new Map<string, Order>();

  async findById(id: string): Promise<Order | null> {
    return this.#orders.get(id) ?? null;
  }

  async findAll(): Promise<Order[]> {
    return [...this.#orders.values()];
  }

  async save(order: Order): Promise<void> {
    this.#orders.set(order.id, order);
  }
}
