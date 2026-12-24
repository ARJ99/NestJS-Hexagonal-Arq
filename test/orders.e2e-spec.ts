import request from 'supertest';
import {
  closeTestApp,
  createTestApp,
  resetDatabase,
  type TestApp,
} from './support/test-app.js';

describe('Orders (e2e)', () => {
  let context: TestApp;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(context.prisma);
  });

  afterAll(async () => {
    await closeTestApp(context);
  });

  function http() {
    return request(context.app.getHttpServer());
  }

  async function createProduct(overrides: Partial<{ sku: string; salePriceCents: number }> = {}) {
    const res = await http()
      .post('/products')
      .send({
        name: 'Coffee beans',
        sku: overrides.sku ?? 'COF-001',
        costPriceCents: 800,
        salePriceCents: overrides.salePriceCents ?? 1200,
      })
      .expect(201);
    return res.body as { id: string; sku: string; salePriceCents: number };
  }

  async function createOrder() {
    const res = await http()
      .post('/orders')
      .send({ customerName: 'Ada Lovelace' })
      .expect(201);
    return res.body as { id: string };
  }

  it('POST /orders creates an empty Draft order', async () => {
    const res = await http()
      .post('/orders')
      .send({ customerName: 'Ada Lovelace' })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.customerName).toBe('Ada Lovelace');
    expect(res.body.status).toBe('Draft');
    expect(res.body.lines).toEqual([]);
    expect(res.body.subtotalCents).toBe(0);
    expect(res.body.discountCents).toBe(0);
    expect(res.body.totalCents).toBe(0);
  });

  it('POST /orders refuses an empty customer name with 422', async () => {
    const res = await http().post('/orders').send({ customerName: '   ' }).expect(422);
    expect(res.body.error).toBe('InvalidCustomerNameError');
  });

  it('POST /orders/:id/lines snapshots the product price and computes line and order totals', async () => {
    const product = await createProduct({ salePriceCents: 1200 });
    const order = await createOrder();

    const res = await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 2 })
      .expect(201);

    expect(res.body.lines).toHaveLength(1);
    expect(res.body.lines[0]).toMatchObject({
      productId: product.id,
      productName: 'Coffee beans',
      unitPriceCents: 1200,
      quantity: 2,
      lineAmountCents: 2400,
    });
    expect(res.body.subtotalCents).toBe(2400);
    expect(res.body.discountCents).toBe(0);
    expect(res.body.totalCents).toBe(2400);
  });

  it('merges a repeated product into one line and keeps the original Price Snapshot', async () => {
    const product = await createProduct({ salePriceCents: 1200 });
    const order = await createOrder();
    await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 2 })
      .expect(201);

    // The catalog price moves after the line was added.
    await http()
      .patch(`/products/${product.id}/price`)
      .send({ newPriceCents: 1500 })
      .expect(200);

    const res = await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 3 })
      .expect(201);

    expect(res.body.lines).toHaveLength(1);
    expect(res.body.lines[0].quantity).toBe(5);
    expect(res.body.lines[0].unitPriceCents).toBe(1200);
    expect(res.body.totalCents).toBe(6000);
  });

  it('DELETE /orders/:id/lines/:productId removes the line from a Draft order', async () => {
    const product = await createProduct();
    const order = await createOrder();
    await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 1 })
      .expect(201);

    const res = await http()
      .delete(`/orders/${order.id}/lines/${product.id}`)
      .expect(200);

    expect(res.body.lines).toEqual([]);
    expect(res.body.totalCents).toBe(0);
  });

  it('POST /orders/:id/place refuses an empty order with 422', async () => {
    const order = await createOrder();

    const res = await http().post(`/orders/${order.id}/place`).expect(422);
    expect(res.body.error).toBe('OrderHasNoLinesError');
  });

  it('POST /orders/:id/place on 10 units applies the Bulk Discount and locks the order', async () => {
    const product = await createProduct({ salePriceCents: 1200 });
    const order = await createOrder();
    await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 10 })
      .expect(201);

    const placed = await http().post(`/orders/${order.id}/place`).expect(200);

    expect(placed.body.status).toBe('Placed');
    expect(placed.body.subtotalCents).toBe(12000);
    expect(placed.body.discountCents).toBe(600); // 5% of 12000
    expect(placed.body.totalCents).toBe(11400);

    const addAfterPlace = await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 1 })
      .expect(409);
    expect(addAfterPlace.body.error).toBe('InvalidOrderStateError');

    await http().post(`/orders/${order.id}/place`).expect(409);
  });

  it('POST /orders/:id/cancel cancels a Placed order and refuses a second cancel with 409', async () => {
    const product = await createProduct();
    const order = await createOrder();
    await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 1 })
      .expect(201);
    await http().post(`/orders/${order.id}/place`).expect(200);

    const cancelled = await http().post(`/orders/${order.id}/cancel`).expect(200);
    expect(cancelled.body.status).toBe('Cancelled');

    const again = await http().post(`/orders/${order.id}/cancel`).expect(409);
    expect(again.body.error).toBe('InvalidOrderStateError');
  });

  it('refuses unknown orders and products with 404 and bad quantities with 422', async () => {
    const product = await createProduct();
    const order = await createOrder();

    const unknownOrder = await http()
      .post('/orders/missing/lines')
      .send({ productId: product.id, quantity: 1 })
      .expect(404);
    expect(unknownOrder.body.error).toBe('OrderNotFoundError');

    const unknownProduct = await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: 'missing', quantity: 1 })
      .expect(404);
    expect(unknownProduct.body.error).toBe('ProductNotFoundError');

    const badQuantity = await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 0 })
      .expect(422);
    expect(badQuantity.body.error).toBe('InvalidQuantityError');
  });

  it('GET /orders lists orders and GET /orders/:id returns 404 for an unknown one', async () => {
    await createOrder();
    await createOrder();

    const list = await http().get('/orders').expect(200);
    expect(list.body).toHaveLength(2);

    const missing = await http().get('/orders/missing').expect(404);
    expect(missing.body.error).toBe('OrderNotFoundError');
  });

  it('keeps an order intact after its product is deleted (Price Snapshot)', async () => {
    const product = await createProduct({ salePriceCents: 1200 });
    const order = await createOrder();
    await http()
      .post(`/orders/${order.id}/lines`)
      .send({ productId: product.id, quantity: 2 })
      .expect(201);

    await http().delete(`/products/${product.id}`).expect(204);

    const res = await http().get(`/orders/${order.id}`).expect(200);
    expect(res.body.lines).toHaveLength(1);
    expect(res.body.lines[0].productId).toBe(product.id);
    expect(res.body.lines[0].unitPriceCents).toBe(1200);
    expect(res.body.totalCents).toBe(2400);
  });
});
