import { Money } from '../../../shared/domain/value-objects/money.js';
import { InvalidQuantityError } from '../../../shared/domain/errors/invalid-quantity.error.js';
import { Product } from '../../../products/domain/entities/product.js';
import { ProductNotFoundError } from '../../../products/domain/errors/product-not-found.error.js';
import { ProductRepository } from '../../../products/domain/repositories/product.repository.js';
import { Sku } from '../../../products/domain/value-objects/sku.js';
import { Order, OrderStatus } from '../../domain/entities/order.js';
import { InvalidCustomerNameError } from '../../domain/errors/invalid-customer-name.error.js';
import { InvalidOrderStateError } from '../../domain/errors/invalid-order-state.error.js';
import { OrderHasNoLinesError } from '../../domain/errors/order-has-no-lines.error.js';
import { OrderNotFoundError } from '../../domain/errors/order-not-found.error.js';
import { OrderRepository } from '../../domain/repositories/order.repository.js';
import { AddOrderLineUseCase } from './add-order-line.use-case.js';
import { CancelOrderUseCase } from './cancel-order.use-case.js';
import { CreateOrderUseCase } from './create-order.use-case.js';
import { GetOrderUseCase } from './get-order.use-case.js';
import { ListOrdersUseCase } from './list-orders.use-case.js';
import { PlaceOrderUseCase } from './place-order.use-case.js';
import { RemoveOrderLineUseCase } from './remove-order-line.use-case.js';

class FakeProductRepository extends ProductRepository {
  readonly #products = new Map<string, Product>();

  async findById(id: string): Promise<Product | null> {
    return this.#products.get(id) ?? null;
  }

  async findBySku(sku: Sku): Promise<Product | null> {
    for (const product of this.#products.values()) {
      if (product.sku.equals(sku)) return product;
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

class FakeOrderRepository extends OrderRepository {
  readonly #orders = new Map<string, Order>();

  async findById(id: string): Promise<Order | null> {
    return this.#orders.get(id) ?? null;
  }

  async findAll(): Promise<Order[]> {
    return [...this.#orders.values()];
  }

  async save(order: Order): Promise<void> {
    this.#orders.set(order.id, order);
  }
}

function seedProduct(
  products: ProductRepository,
  overrides: Partial<{ sku: string; salePrice: string }> = {},
): Product {
  const product = new Product({
    id: 'prod-' + Math.random().toString(36).slice(2),
    sku: new Sku(overrides.sku ?? 'COF-001'),
    name: 'Coffee beans',
    costPrice: Money.fromDollars('8.00'),
    salePrice: Money.fromDollars(overrides.salePrice ?? '12.00'),
  });
  void products.save(product);
  return product;
}

describe('order use cases', () => {
  let orders: OrderRepository;
  let products: ProductRepository;

  beforeEach(() => {
    orders = new FakeOrderRepository();
    products = new FakeProductRepository();
  });

  describe('CreateOrderUseCase', () => {
    it('creates and persists a Draft order with an assigned id', async () => {
      const create = new CreateOrderUseCase(orders);

      const order = await create.execute({ customerName: 'Ada Lovelace' });

      expect(order.id).toBeDefined();
      expect(order.customerName).toBe('Ada Lovelace');
      expect(order.status).toBe(OrderStatus.Draft);
      expect(await orders.findById(order.id)).toBe(order);
    });

    it('refuses an empty customer name', async () => {
      const create = new CreateOrderUseCase(orders);

      await expect(create.execute({ customerName: '  ' })).rejects.toThrow(
        InvalidCustomerNameError,
      );
    });
  });

  describe('AddOrderLineUseCase', () => {
    it('snapshots the product name and sale price onto a new line', async () => {
      const product = seedProduct(products, { salePrice: '12.00' });
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      const addLine = new AddOrderLineUseCase(orders, products);

      const updated = await addLine.execute({
        orderId: order.id,
        productId: product.id,
        quantity: 2,
      });

      expect(updated.lines).toHaveLength(1);
      expect(updated.lines[0].productName).toBe('Coffee beans');
      expect(updated.lines[0].unitPrice.toDollars()).toBe('12.00');
      expect(updated.lines[0].quantity.value).toBe(2);
    });

    it('merges a repeated product and keeps the price from when the line was first added', async () => {
      const product = seedProduct(products, { salePrice: '12.00' });
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      const addLine = new AddOrderLineUseCase(orders, products);
      await addLine.execute({
        orderId: order.id,
        productId: product.id,
        quantity: 2,
      });

      product.changePrice(Money.fromDollars('15.00')); // catalog price moves later
      const updated = await addLine.execute({
        orderId: order.id,
        productId: product.id,
        quantity: 3,
      });

      expect(updated.lines).toHaveLength(1);
      expect(updated.lines[0].quantity.value).toBe(5);
      expect(updated.lines[0].unitPrice.toDollars()).toBe('12.00');
    });

    it('throws OrderNotFoundError for an unknown order', async () => {
      const product = seedProduct(products);
      const addLine = new AddOrderLineUseCase(orders, products);

      await expect(
        addLine.execute({ orderId: 'missing', productId: product.id, quantity: 1 }),
      ).rejects.toThrow(OrderNotFoundError);
    });

    it('throws ProductNotFoundError for an unknown product', async () => {
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      const addLine = new AddOrderLineUseCase(orders, products);

      await expect(
        addLine.execute({ orderId: order.id, productId: 'missing', quantity: 1 }),
      ).rejects.toThrow(ProductNotFoundError);
    });

    it.each([0, 1000, 1.5])('refuses quantity %s', async (quantity) => {
      const product = seedProduct(products);
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      const addLine = new AddOrderLineUseCase(orders, products);

      await expect(
        addLine.execute({ orderId: order.id, productId: product.id, quantity }),
      ).rejects.toThrow(InvalidQuantityError);
    });

    it('refuses to add a line to an order that is no longer Draft', async () => {
      const product = seedProduct(products);
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      const addLine = new AddOrderLineUseCase(orders, products);
      await addLine.execute({
        orderId: order.id,
        productId: product.id,
        quantity: 1,
      });
      await new PlaceOrderUseCase(orders).execute(order.id);

      await expect(
        addLine.execute({ orderId: order.id, productId: product.id, quantity: 1 }),
      ).rejects.toThrow(InvalidOrderStateError);
    });
  });

  describe('RemoveOrderLineUseCase', () => {
    it('removes a line from a Draft order', async () => {
      const product = seedProduct(products);
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      await new AddOrderLineUseCase(orders, products).execute({
        orderId: order.id,
        productId: product.id,
        quantity: 1,
      });

      const updated = await new RemoveOrderLineUseCase(orders).execute({
        orderId: order.id,
        productId: product.id,
      });

      expect(updated.lines).toHaveLength(0);
    });

    it('throws OrderNotFoundError for an unknown order', async () => {
      await expect(
        new RemoveOrderLineUseCase(orders).execute({
          orderId: 'missing',
          productId: 'p1',
        }),
      ).rejects.toThrow(OrderNotFoundError);
    });
  });

  describe('PlaceOrderUseCase', () => {
    it('moves a Draft order with lines to Placed', async () => {
      const product = seedProduct(products);
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      await new AddOrderLineUseCase(orders, products).execute({
        orderId: order.id,
        productId: product.id,
        quantity: 1,
      });

      const placed = await new PlaceOrderUseCase(orders).execute(order.id);

      expect(placed.status).toBe(OrderStatus.Placed);
      expect((await orders.findById(order.id))?.status).toBe(OrderStatus.Placed);
    });

    it('refuses to place an order with no lines', async () => {
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });

      await expect(new PlaceOrderUseCase(orders).execute(order.id)).rejects.toThrow(
        OrderHasNoLinesError,
      );
    });

    it('throws OrderNotFoundError for an unknown order', async () => {
      await expect(
        new PlaceOrderUseCase(orders).execute('missing'),
      ).rejects.toThrow(OrderNotFoundError);
    });
  });

  describe('CancelOrderUseCase', () => {
    it('cancels a Draft order', async () => {
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });

      const cancelled = await new CancelOrderUseCase(orders).execute(order.id);

      expect(cancelled.status).toBe(OrderStatus.Cancelled);
    });

    it('refuses to cancel a Cancelled order', async () => {
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      await new CancelOrderUseCase(orders).execute(order.id);

      await expect(
        new CancelOrderUseCase(orders).execute(order.id),
      ).rejects.toThrow(InvalidOrderStateError);
    });
  });

  describe('GetOrderUseCase and ListOrdersUseCase', () => {
    it('returns an existing order and throws for a missing one', async () => {
      const order = await new CreateOrderUseCase(orders).execute({
        customerName: 'Ada Lovelace',
      });
      const get = new GetOrderUseCase(orders);

      await expect(get.execute(order.id)).resolves.toBe(order);
      await expect(get.execute('missing')).rejects.toThrow(OrderNotFoundError);
    });

    it('lists every stored order', async () => {
      const create = new CreateOrderUseCase(orders);
      await create.execute({ customerName: 'Ada Lovelace' });
      await create.execute({ customerName: 'Grace Hopper' });

      await expect(new ListOrdersUseCase(orders).execute()).resolves.toHaveLength(2);
    });
  });
});
