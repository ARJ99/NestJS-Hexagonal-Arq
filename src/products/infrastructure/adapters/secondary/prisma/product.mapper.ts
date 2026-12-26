import type { Prisma } from '../../../../../generated/prisma/client.js';
import { Product } from '../../../../domain/entities/product.js';
import { Money } from '../../../../../shared/domain/value-objects/money.js';
import { Sku } from '../../../../domain/value-objects/sku.js';

/** The row shape Prisma returns from the `products` table. */
export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  costPrice: Prisma.Decimal;
  salePrice: Prisma.Decimal;
}

/** The shape written to the `products` table (Decimal columns accept strings). */
export interface ProductWriteRow {
  id: string;
  sku: string;
  name: string;
  costPrice: string;
  salePrice: string;
}

export function toProductDomain(row: ProductRow): Product {
  return new Product({
    id: row.id,
    sku: new Sku(row.sku),
    name: row.name,
    costPrice: Money.fromDollars(row.costPrice.toFixed(2)),
    salePrice: Money.fromDollars(row.salePrice.toFixed(2)),
  });
}

export function toProductPersistence(product: Product): ProductWriteRow {
  return {
    id: product.id,
    sku: product.sku.value,
    name: product.name,
    costPrice: product.costPrice.toDollars(),
    salePrice: product.salePrice.toDollars(),
  };
}
