import type { PrismaClient } from '../../../../../generated/prisma/client.js';
import { Product } from '../../../../domain/entities/product.js';
import { ProductRepository } from '../../../../domain/repositories/product.repository.js';
import { Sku } from '../../../../domain/value-objects/sku.js';
import { toProductDomain, toProductPersistence } from './product.mapper.js';

/**
 * The driven adapter for PostgreSQL via Prisma. It is the only class in
 * the products module that knows tables, columns or the Prisma client.
 */
export class PrismaProductRepository extends ProductRepository {
  constructor(private readonly prisma: PrismaClient) {
    super();
  }

  async findById(id: string): Promise<Product | null> {
    const row = await this.prisma.product.findUnique({ where: { id } });
    return row ? toProductDomain(row) : null;
  }

  async findBySku(sku: Sku): Promise<Product | null> {
    const row = await this.prisma.product.findUnique({
      where: { sku: sku.value },
    });
    return row ? toProductDomain(row) : null;
  }

  async findAll(): Promise<Product[]> {
    const rows = await this.prisma.product.findMany({
      orderBy: { sku: 'asc' },
    });
    return rows.map(toProductDomain);
  }

  async save(product: Product): Promise<void> {
    const data = toProductPersistence(product);
    await this.prisma.product.upsert({
      where: { id: data.id },
      create: data,
      update: {
        sku: data.sku,
        name: data.name,
        costPriceCents: data.costPriceCents,
        salePriceCents: data.salePriceCents,
      },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.product.deleteMany({ where: { id } });
  }
}
