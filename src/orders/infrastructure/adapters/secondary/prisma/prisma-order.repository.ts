import type { PrismaClient } from '../../../../../generated/prisma/client.js';
import { Order } from '../../../../domain/entities/order.js';
import { OrderRepository } from '../../../../domain/repositories/order.repository.js';
import { toOrderDomain, toOrderPersistence } from './order.mapper.js';

/**
 * The driven adapter for PostgreSQL via Prisma.
 *
 * Saving writes the aggregate as a whole: upsert the order row, replace
 * its lines, all in one batched transaction so an Order is never left
 * half-saved.
 */
export class PrismaOrderRepository extends OrderRepository {
  constructor(private readonly prisma: PrismaClient) {
    super();
  }

  async findById(id: string): Promise<Order | null> {
    const row = await this.prisma.order.findUnique({
      where: { id },
      include: { lines: { orderBy: { productId: 'asc' } } },
    });
    return row ? toOrderDomain(row) : null;
  }

  async findAll(): Promise<Order[]> {
    const rows = await this.prisma.order.findMany({
      include: { lines: { orderBy: { productId: 'asc' } } },
      orderBy: { id: 'asc' },
    });
    return rows.map(toOrderDomain);
  }

  async save(order: Order): Promise<void> {
    const data = toOrderPersistence(order);

    const operations = [
      this.prisma.order.upsert({
        where: { id: data.id },
        create: {
          id: data.id,
          customerName: data.customerName,
          status: data.status,
        },
        update: {
          customerName: data.customerName,
          status: data.status,
        },
      }),
      this.prisma.orderLine.deleteMany({ where: { orderId: data.id } }),
    ];

    if (data.lines.length > 0) {
      operations.push(
        this.prisma.orderLine.createMany({
          data: data.lines.map((line) => ({
            orderId: data.id,
            productId: line.productId,
            productName: line.productName,
            unitPriceCents: line.unitPriceCents,
            quantity: line.quantity,
          })),
        }),
      );
    }

    await this.prisma.$transaction(operations);
  }
}
