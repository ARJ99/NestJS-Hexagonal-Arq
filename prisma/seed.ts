import { randomUUID } from 'node:crypto';
import { PrismaNeon } from '@prisma/adapter-neon';
import { config } from 'dotenv';
import { PrismaClient } from '../src/generated/prisma/client.js';

config({ path: ['.env.local', '.env'] });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set; run `neon deploy` first.');
}

const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });

const products = [
  {
    id: randomUUID(),
    sku: 'COF-001',
    name: 'Coffee beans',
    costPrice: '8.00',
    salePrice: '12.00',
  },
  {
    id: randomUUID(),
    sku: 'TEA-001',
    name: 'Green tea',
    costPrice: '3.00',
    salePrice: '5.00',
  },
  {
    id: randomUUID(),
    sku: 'MUG-001',
    name: 'Ceramic mug',
    costPrice: '4.50',
    salePrice: '9.00',
  },
];

for (const product of products) {
  await prisma.product.upsert({
    where: { sku: product.sku },
    create: product,
    update: {
      name: product.name,
      costPrice: product.costPrice,
      salePrice: product.salePrice,
    },
  });
}

console.log(`Seeded ${products.length} products.`);
await prisma.$disconnect();
