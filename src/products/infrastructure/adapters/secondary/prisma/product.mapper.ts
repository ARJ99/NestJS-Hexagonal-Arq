import { Product } from '../../../../domain/entities/product.js';
import { Money } from '../../../../../shared/domain/value-objects/money.js';
import { Sku } from '../../../../domain/value-objects/sku.js';

/** The row shape Prisma stores in the `products` table. */
export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  costPriceCents: number;
  salePriceCents: number;
}

export function toProductDomain(row: ProductRow): Product {
  return new Product({
    id: row.id,
    sku: new Sku(row.sku),
    name: row.name,
    costPrice: Money.fromCents(row.costPriceCents),
    salePrice: Money.fromCents(row.salePriceCents),
  });
}

export function toProductPersistence(product: Product): ProductRow {
  return {
    id: product.id,
    sku: product.sku.value,
    name: product.name,
    costPriceCents: product.costPrice.cents,
    salePriceCents: product.salePrice.cents,
  };
}
