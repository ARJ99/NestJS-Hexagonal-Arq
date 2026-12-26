import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { Money } from '../../src/shared/domain/value-objects/money.js';
import { Quantity } from '../../src/shared/domain/value-objects/quantity.js';
import { Order, OrderStatus } from '../../src/orders/domain/entities/order.js';
import { PrismaOrderRepository } from '../../src/orders/infrastructure/adapters/secondary/prisma/prisma-order.repository.js';
import {
  createTestPrismaClient,
  resetDatabase,
} from '../support/test-database.js';

function makeDraftOrder(id: string): Order {
  return new Order({
    id,
    customerName: 'Ada Lovelace',
    status: OrderStatus.Draft,
    lines: [],
  });
}

function snapshot(productId: string, price: string) {
  return {
    productId,
    productName: `Product ${productId}`,
    unitPrice: Money.fromDollars(price),
  };
}

describe('PrismaOrderRepository (integration)', () => {
  let prisma: PrismaClient;
  let repository: PrismaOrderRepository;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    repository = new PrismaOrderRepository(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('saves a Draft order with no lines and reads it back', async () => {
    await repository.save(makeDraftOrder('o1'));

    const found = await repository.findById('o1');

    expect(found).not.toBeNull();
    expect(found?.customerName).toBe('Ada Lovelace');
    expect(found?.status).toBe(OrderStatus.Draft);
    expect(found?.lines).toHaveLength(0);
  });

  it('saves an order with lines and restores price snapshots and quantities', async () => {
    const order = makeDraftOrder('o1');
    order.addLine(snapshot('p1', '12.00'), new Quantity(2));
    order.addLine(snapshot('p2', '5.00'), new Quantity(7));
    await repository.save(order);

    const found = await repository.findById('o1');

    expect(found?.lines).toHaveLength(2);
    const line = found?.lines.find((candidate) => candidate.productId === 'p1');
    expect(line?.productName).toBe('Product p1');
    expect(line?.unitPrice.toDollars()).toBe('12.00');
    expect(line?.quantity.value).toBe(2);
  });

  it('persists a status change and replaces lines as a whole on save', async () => {
    const order = makeDraftOrder('o1');
    order.addLine(snapshot('p1', '12.00'), new Quantity(1));
    order.addLine(snapshot('p2', '5.00'), new Quantity(1));
    await repository.save(order);

    order.removeLine('p2');
    order.place();
    await repository.save(order);

    const found = await repository.findById('o1');
    expect(found?.status).toBe(OrderStatus.Placed);
    expect(found?.lines.map((line) => line.productId)).toEqual(['p1']);
  });

  it('lists all orders with their lines', async () => {
    const first = makeDraftOrder('o1');
    first.addLine(snapshot('p1', '12.00'), new Quantity(1));
    await repository.save(first);
    await repository.save(makeDraftOrder('o2'));

    const all = await repository.findAll();

    expect(all.map((order) => order.id)).toEqual(['o1', 'o2']);
    expect(all[0].lines).toHaveLength(1);
  });

  it('returns null for an unknown order', async () => {
    expect(await repository.findById('missing')).toBeNull();
  });

  it('caps an order to one line per product at the database level', async () => {
    await repository.save(makeDraftOrder('o1'));

    await expect(
      prisma.orderLine.createMany({
        data: [
          { orderId: 'o1', productId: 'p1', productName: 'A', unitPrice: '1.00', quantity: 1 },
          { orderId: 'o1', productId: 'p1', productName: 'A', unitPrice: '1.00', quantity: 1 },
        ],
      }),
    ).rejects.toThrow();
  });
});
