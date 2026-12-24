import { Product } from '../../../../../domain/entities/product.js';

/**
 * The HTTP face of a Product. The domain entity stays free to use
 * private state and getters; this mapping is where its shape is
 * flattened into plain JSON-safe data.
 */
export interface ProductResponse {
  id: string;
  sku: string;
  name: string;
  costPriceCents: number;
  salePriceCents: number;
}

export function toProductResponse(product: Product): ProductResponse {
  return {
    id: product.id,
    sku: product.sku.value,
    name: product.name,
    costPriceCents: product.costPrice.cents,
    salePriceCents: product.salePrice.cents,
  };
}
