import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

describe('Products (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /products creates a product and returns it', async () => {
    const res = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Coffee beans', costPrice: 8, salePrice: 12 })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.name).toBe('Coffee beans');
    expect(res.body.salePrice).toBe(12);
  });

  it('POST /products refuses a sale price below the cost price with 422', async () => {
    const res = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Undercut', costPrice: 10, salePrice: 5 })
      .expect(422);

    expect(res.body.error).toBe('PriceFloorViolationError');
  });

  it('PATCH /products/:id/price changes the price', async () => {
    const created = await request(app.getHttpServer())
      .post('/products')
      .send({ name: 'Tea', costPrice: 3, salePrice: 5 });
    const id = created.body.id as string;

    await request(app.getHttpServer())
      .patch(`/products/${id}/price`)
      .send({ newPrice: 6 })
      .expect(200);
  });

  it('GET /products/:id returns 404 for an unknown product', async () => {
    const res = await request(app.getHttpServer())
      .get('/products/missing-id')
      .expect(404);

    expect(res.body.error).toBe('ProductNotFoundError');
  });
});
