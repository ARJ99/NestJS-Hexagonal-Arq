import request from 'supertest';
import {
  closeTestApp,
  createTestApp,
  resetDatabase,
  type TestApp,
} from './support/test-app.js';

describe('Products (e2e)', () => {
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

  function postProduct(body: Record<string, unknown>) {
    return request(context.app.getHttpServer()).post('/products').send(body);
  }

  it('POST /products creates a product and returns it in dollars', async () => {
    const res = await postProduct({
      name: 'Coffee beans',
      sku: 'cof-001',
      costPrice: '8.00',
      salePrice: '12.00',
    }).expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.sku).toBe('COF-001');
    expect(res.body.name).toBe('Coffee beans');
    expect(res.body.costPrice).toBe('8.00');
    expect(res.body.salePrice).toBe('12.00');
  });

  it('POST /products normalizes dollar amounts to two decimals', async () => {
    const res = await postProduct({
      name: 'Coffee beans',
      sku: 'COF-001',
      costPrice: '8',
      salePrice: '12.5',
    }).expect(201);

    expect(res.body.costPrice).toBe('8.00');
    expect(res.body.salePrice).toBe('12.50');
  });

  it('POST /products refuses a malformed price with 400', async () => {
    const body = {
      name: 'Coffee beans',
      sku: 'COF-001',
      costPrice: '8.00',
      salePrice: '12.00',
    };

    await postProduct({ ...body, salePrice: '12.555' }).expect(400);
    await postProduct({ ...body, salePrice: '12,50' }).expect(400);
    await postProduct({ ...body, salePrice: '-1.00' }).expect(400);
    await postProduct({ ...body, salePrice: 1200 }).expect(400);
  });

  it('POST /products refuses a duplicate SKU with 409', async () => {
    const body = {
      name: 'Coffee beans',
      sku: 'COF-001',
      costPrice: '8.00',
      salePrice: '12.00',
    };
    await postProduct(body).expect(201);

    const res = await postProduct({ ...body, name: 'More coffee' }).expect(409);

    expect(res.body.error).toBe('SkuAlreadyExistsError');
  });

  it('POST /products refuses a malformed SKU with 422', async () => {
    const res = await postProduct({
      name: 'Coffee beans',
      sku: 'AB',
      costPrice: '8.00',
      salePrice: '12.00',
    }).expect(422);

    expect(res.body.error).toBe('InvalidSkuError');
  });

  it('POST /products refuses a sale price below the cost price with 422', async () => {
    const res = await postProduct({
      name: 'Undercut',
      sku: 'UND-001',
      costPrice: '10.00',
      salePrice: '5.00',
    }).expect(422);

    expect(res.body.error).toBe('PriceFloorViolationError');
  });

  it('POST /products rejects a payload with missing fields with 400', async () => {
    await postProduct({ name: 'No SKU', costPrice: '8.00', salePrice: '12.00' }).expect(
      400,
    );
  });

  it('GET /products/:id returns the product or 404', async () => {
    const created = await postProduct({
      name: 'Tea',
      sku: 'TEA-001',
      costPrice: '3.00',
      salePrice: '5.00',
    });

    const found = await request(context.app.getHttpServer())
      .get(`/products/${created.body.id}`)
      .expect(200);
    expect(found.body.sku).toBe('TEA-001');

    const missing = await request(context.app.getHttpServer())
      .get('/products/missing-id')
      .expect(404);
    expect(missing.body.error).toBe('ProductNotFoundError');
  });

  it('PATCH /products/:id/price changes the price, or refuses below the Price Floor', async () => {
    const created = await postProduct({
      name: 'Tea',
      sku: 'TEA-001',
      costPrice: '3.00',
      salePrice: '5.00',
    });
    const id = created.body.id as string;

    const updated = await request(context.app.getHttpServer())
      .patch(`/products/${id}/price`)
      .send({ newPrice: '6.00' })
      .expect(200);
    expect(updated.body.salePrice).toBe('6.00');

    const refused = await request(context.app.getHttpServer())
      .patch(`/products/${id}/price`)
      .send({ newPrice: '2.00' })
      .expect(422);
    expect(refused.body.error).toBe('PriceFloorViolationError');
  });

  it('DELETE /products/:id removes the product', async () => {
    const created = await postProduct({
      name: 'Tea',
      sku: 'TEA-001',
      costPrice: '3.00',
      salePrice: '5.00',
    });
    const id = created.body.id as string;

    await request(context.app.getHttpServer()).delete(`/products/${id}`).expect(204);
    await request(context.app.getHttpServer()).get(`/products/${id}`).expect(404);
  });
});
