import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { Money } from '../../src/shared/domain/value-objects/money.js';
import { Product } from '../../src/products/domain/entities/product.js';
import { Sku } from '../../src/products/domain/value-objects/sku.js';
import { PrismaProductRepository } from '../../src/products/infrastructure/adapters/secondary/prisma/prisma-product.repository.js';
import {
  createTestPrismaClient,
  resetDatabase,
} from '../support/test-database.js';

function makeProduct(overrides: Partial<{ id: string; sku: string; salePrice: string }> = {}): Product {
  return new Product({
    id: overrides.id ?? 'p-' + Math.random().toString(36).slice(2),
    sku: new Sku(overrides.sku ?? 'COF-001'),
    name: 'Coffee beans',
    costPrice: Money.fromDollars('8.00'),
    salePrice: Money.fromDollars(overrides.salePrice ?? '12.00'),
  });
}

describe('PrismaProductRepository (integration)', () => {
  let prisma: PrismaClient;
  let repository: PrismaProductRepository;

  beforeAll(() => {
    prisma = createTestPrismaClient();
    repository = new PrismaProductRepository(prisma);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('saves a product and reads it back by id with its value objects intact', async () => {
    const product = makeProduct({ id: 'p1', sku: 'cof-001', salePrice: '12.50' });
    await repository.save(product);

    const found = await repository.findById('p1');

    expect(found).not.toBeNull();
    expect(found?.id).toBe('p1');
    expect(found?.sku.value).toBe('COF-001');
    expect(found?.name).toBe('Coffee beans');
    expect(found?.costPrice.toDollars()).toBe('8.00');
    expect(found?.salePrice.toDollars()).toBe('12.50');
  });

  it('finds a product by SKU', async () => {
    await repository.save(makeProduct({ id: 'p1', sku: 'TEA-001' }));

    const found = await repository.findBySku(new Sku('tea-001'));

    expect(found?.id).toBe('p1');
    expect(await repository.findBySku(new Sku('NOPE-001'))).toBeNull();
  });

  it('updates an existing product on save', async () => {
    const product = makeProduct({ id: 'p1', salePrice: '12.00' });
    await repository.save(product);

    product.changePrice(Money.fromDollars('15.00'));
    await repository.save(product);

    const found = await repository.findById('p1');
    expect(found?.salePrice.toDollars()).toBe('15.00');
    expect(await repository.findAll()).toHaveLength(1);
  });

  it('lists products ordered by SKU', async () => {
    await repository.save(makeProduct({ id: 'p2', sku: 'TEA-001' }));
    await repository.save(makeProduct({ id: 'p1', sku: 'COF-001' }));

    const all = await repository.findAll();
    expect(all.map((product) => product.sku.value)).toEqual(['COF-001', 'TEA-001']);
  });

  it('deletes a product', async () => {
    await repository.save(makeProduct({ id: 'p1' }));

    await repository.delete('p1');

    expect(await repository.findById('p1')).toBeNull();
    await expect(repository.delete('missing')).resolves.toBeUndefined();
  });

  it('enforces one product per SKU at the database level', async () => {
    await repository.save(makeProduct({ id: 'p1', sku: 'COF-001' }));

    await expect(
      repository.save(makeProduct({ id: 'p2', sku: 'COF-001' })),
    ).rejects.toThrow();
  });
});
