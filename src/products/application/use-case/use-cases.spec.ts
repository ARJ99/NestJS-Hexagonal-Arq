import { Product } from '../../domain/entities/product.js';
import { PriceFloorViolationError } from '../../domain/errors/price-floor-violation.error.js';
import { ProductNotFoundError } from '../../domain/errors/product-not-found.error.js';
import { ChangePriceUseCase } from './change-price.use-case.js';
import { CreateProductUseCase } from './create-product.use-case.js';
import { DeleteProductUseCase } from './delete-product.use-case.js';
import { GetProductUseCase } from './get-product.use-case.js';
import { ListProductsUseCase } from './list-products.use-case.js';
import { ProductRepository } from '../../domain/repositories/product.repository.js';

// A hand-rolled fake: implements the port, stores nothing anywhere real.
// This is only possible because the port is an interface we own.
class FakeProductRepository implements ProductRepository {
  readonly #products = new Map<string, Product>();

  async findById(id: string): Promise<Product | null> {
    return this.#products.get(id) ?? null;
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
    it('assigns an id, persists and returns the new product', async () => {
      const create = new CreateProductUseCase(repository);

      const created = await create.execute({
        name: 'Coffee beans',
        costPrice: 8,
        salePrice: 12,
      });

      expect(created.id).toBeDefined();
      expect(created.name).toBe('Coffee beans');
      expect(await repository.findById(created.id)).toEqual(created);
    });

    it('lets the Price Floor violation bubble up untouched', async () => {
      const create = new CreateProductUseCase(repository);

      await expect(
        create.execute({ name: 'Coffee beans', costPrice: 10, salePrice: 5 }),
      ).rejects.toThrow(PriceFloorViolationError);
    });
  });

  describe('GetProductUseCase', () => {
    it('returns the product when it exists', async () => {
      const product = await seed(repository, { costPrice: 8, salePrice: 12 });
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
      await seed(repository, { costPrice: 8, salePrice: 12 });
      await seed(repository, { costPrice: 2, salePrice: 3 });
      const list = new ListProductsUseCase(repository);

      await expect(list.execute()).resolves.toHaveLength(2);
    });
  });

  describe('ChangePriceUseCase', () => {
    it('changes the price of an existing product and persists it', async () => {
      const product = await seed(repository, { costPrice: 8, salePrice: 12 });
      const changePrice = new ChangePriceUseCase(repository);

      await changePrice.execute({ productId: product.id, newPrice: 15 });

      const stored = await repository.findById(product.id);
      expect(stored?.salePrice).toBe(15);
    });

    it('throws ProductNotFoundError when the product does not exist', async () => {
      const changePrice = new ChangePriceUseCase(repository);

      await expect(
        changePrice.execute({ productId: 'missing-id', newPrice: 15 }),
      ).rejects.toThrow(ProductNotFoundError);
    });
  });

  describe('DeleteProductUseCase', () => {
    it('removes an existing product', async () => {
      const product = await seed(repository, { costPrice: 8, salePrice: 12 });
      const remove = new DeleteProductUseCase(repository);

      await remove.execute(product.id);

      await expect(await repository.findById(product.id)).toBeNull();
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
  prices: { costPrice: number; salePrice: number },
): Promise<Product> {
  const product = new Product({
    id: 'seed-' + Math.random().toString(36).slice(2),
    name: 'Coffee beans',
    ...prices,
  });
  await repository.save(product);
  return product;
}
