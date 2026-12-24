import { Product } from '../../../domain/entities/product.js';
import { ProductRepository } from '../../../domain/repositories/product.repository.js';
import { Sku } from '../../../domain/value-objects/sku.js';

/**
 * The only file in this feature that knows what "storage" means.
 * Swap this for a PrismaProductRepository and nothing above it changes.
 */
export class InMemoryProductRepository extends ProductRepository {
  readonly #products = new Map<string, Product>();

  async findById(id: string): Promise<Product | null> {
    return this.#products.get(id) ?? null;
  }

  async findBySku(sku: Sku): Promise<Product | null> {
    for (const product of this.#products.values()) {
      if (product.sku.equals(sku)) {
        return product;
      }
    }
    return null;
  }

  async findAll(): Promise<Product[]> {
    return [...this.#products.values()];
  }

  async save(product: Product): Promise<void> {
    this.#products.set(product.id, product);
  }

  async delete(id: string): Promise<void> {
    this.#products.delete(id);
  }
}
