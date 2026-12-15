import { Product } from '../../domain/entities/product.js';

/**
 * The HTTP face of a Product. The domain entity stays free to use
 * private state and getters; this mapping is where its shape is
 * flattened into plain JSON-safe data.
 */
export interface ProductResponse {
  id: string;
  name: string;
  costPrice: number;
  salePrice: number;
}

export function toProductResponse(product: Product): ProductResponse {
  return {
    id: product.id,
    name: product.name,
    costPrice: product.costPrice,
    salePrice: product.salePrice,
  };
}
