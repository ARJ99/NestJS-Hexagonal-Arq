import { Money } from '../../../shared/domain/value-objects/money.js';
import { Product } from '../../domain/entities/product.js';
import { InvalidSkuError } from '../../domain/errors/invalid-sku.error.js';
import { PriceFloorViolationError } from '../../domain/errors/price-floor-violation.error.js';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error.js';
import { SkuAlreadyExistsError } from '../../domain/errors/sku-already-exists.error.js';
import { ProductRepository } from '../../domain/repositories/product.repository.js';
import { Sku } from '../../domain/value-objects/sku.js';
import { ChangePriceUseCase } from './change-price.use-case.js';
import { CreateProductUseCase } from './create-product.use-case.js';
import { DeleteProductUseCase } from './delete-product.use-case.js';
import { GetProductUseCase } from './get-product.use-case.js';
import { ListProductsUseCase } from './list-products.use-case.js';

// A hand-rolled fake: implements the port, stores nothing anywhere real.
// This is only possible because the port is a contract we own.
class FakeProductRepository extends ProductRepository {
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

describe('product use cases', () => {
  let repository: ProductRepository;

  beforeEach(() => {
    repository = new FakeProductRepository();
  });

  describe('CreateProductUseCase', () => {
    it('assigns an id, normalizes the SKU, persists and returns the product', async () => {
      const create = new CreateProductUseCase(repository);

      const created = await create.execute({
        name: 'Coffee beans',
        sku: ' cof-001 ',
        costPrice: '8.00',
        salePrice: '12.00',
      });

      expect(created.id).toBeDefined();
      expect(created.sku.value).toBe('COF-001');
      expect(created.name).toBe('Coffee beans');
      expect(created.costPrice.toDollars()).toBe('8.00');
      expect(created.salePrice.toDollars()).toBe('12.00');
      expect(await repository.findById(created.id)).toEqual(created);
    });

    it('normalizes dollar amounts without extra decimals', async () => {
      const create = new CreateProductUseCase(repository);

      const created = await create.execute({
        name: 'Coffee beans',
        sku: 'COF-001',
        costPrice: '8',
        salePrice: '12.5',
      });

      expect(created.costPrice.toDollars()).toBe('8.00');
      expect(created.salePrice.toDollars()).toBe('12.50');
    });

    it('refuses a SKU that already belongs to another product', async () => {
      await seed(repository, { sku: 'COF-001' });
      const create = new CreateProductUseCase(repository);

      await expect(
        create.execute({
          name: 'Other coffee',
          sku: 'cof-001',
          costPrice: '8.00',
          salePrice: '12.00',
        }),
      ).rejects.toThrow(SkuAlreadyExistsError);
    });

    it('refuses a malformed SKU', async () => {
      const create = new CreateProductUseCase(repository);

      await expect(
        create.execute({
          name: 'Coffee beans',
          sku: 'AB',
          costPrice: '8.00',
          salePrice: '12.00',
        }),
      ).rejects.toThrow(InvalidSkuError);
    });

    it('lets the Price Floor violation bubble up untouched', async () => {
      const create = new CreateProductUseCase(repository);

      await expect(
        create.execute({
          name: 'Coffee beans',
          sku: 'COF-001',
          costPrice: '10.00',
          salePrice: '5.00',
        }),
      ).rejects.toThrow(PriceFloorViolationError);
    });
  });

  describe('GetProductUseCase', () => {
    it('returns the product when it exists', async () => {
      const product = await seed(repository);
      const get = new GetProductUseCase(repository);

      await expect(get.execute(product.id)).resolves.toBe(product);
    });

    it('throws ProductNotFoundError when it does not exist', async () => {
      const get = new GetProductUseCase(repository);

      await expect(get.execute('missing-id')).rejects.toThrow(
        ProductNotFoundError,
      );
    });
  });

  describe('ListProductsUseCase', () => {
    it('returns every stored product', async () => {
      await seed(repository, { sku: 'COF-001' });
      await seed(repository, { sku: 'TEA-001' });
      const list = new ListProductsUseCase(repository);

      await expect(list.execute()).resolves.toHaveLength(2);
    });
  });

  describe('ChangePriceUseCase', () => {
    it('changes the price of an existing product and persists it', async () => {
      const product = await seed(repository);
      const changePrice = new ChangePriceUseCase(repository);

      await changePrice.execute({
        productId: product.id,
        newPrice: '15.00',
      });

      const stored = await repository.findById(product.id);
      expect(stored?.salePrice.toDollars()).toBe('15.00');
    });

    it('refuses a new price below the Price Floor', async () => {
      const product = await seed(repository);
      const changePrice = new ChangePriceUseCase(repository);

      await expect(
        changePrice.execute({ productId: product.id, newPrice: '7.00' }),
      ).rejects.toThrow(PriceFloorViolationError);
    });

    it('throws ProductNotFoundError when the product does not exist', async () => {
      const changePrice = new ChangePriceUseCase(repository);

      await expect(
        changePrice.execute({ productId: 'missing-id', newPrice: '15.00' }),
      ).rejects.toThrow(ProductNotFoundError);
    });
  });

  describe('DeleteProductUseCase', () => {
    it('removes an existing product', async () => {
      const product = await seed(repository);
      const remove = new DeleteProductUseCase(repository);

      await remove.execute(product.id);

      expect(await repository.findById(product.id)).toBeNull();
    });

    it('throws ProductNotFoundError when the product does not exist', async () => {
      const remove = new DeleteProductUseCase(repository);

      await expect(remove.execute('missing-id')).rejects.toThrow(
        ProductNotFoundError,
      );
    });
  });
});

async function seed(
  repository: ProductRepository,
  overrides: {
    sku?: string;
    costPrice?: string;
    salePrice?: string;
  } = {},
): Promise<Product> {
  const product = new Product({
    id: 'seed-' + Math.random().toString(36).slice(2),
    sku: new Sku(overrides.sku ?? 'COF-001'),
    name: 'Coffee beans',
    costPrice: Money.fromDollars(overrides.costPrice ?? '8.00'),
    salePrice: Money.fromDollars(overrides.salePrice ?? '12.00'),
  });
  await repository.save(product);
  return product;
}
