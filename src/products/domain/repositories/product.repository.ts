import { Product } from '../entities/product.js';
import { Sku } from '../value-objects/sku.js';

/**
 * The driven port: what the application *needs* from persistence,
 * stated in domain language. Infrastructure implements this;
 * the application never imports infrastructure.
 *
 * Abstract class instead of interface: Nest's DI container needs a
 * runtime token, and interfaces are erased at compile time. An
 * abstract class is both a compile-time contract and a runtime token.
 */
export abstract class ProductRepository {
  abstract findById(id: string): Promise<Product | null>;
  abstract findBySku(sku: Sku): Promise<Product | null>;
  abstract findAll(): Promise<Product[]>;
  abstract save(product: Product): Promise<void>;
  abstract delete(id: string): Promise<void>;
}
