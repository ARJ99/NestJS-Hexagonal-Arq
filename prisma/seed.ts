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
    costPriceCents: 800,
    salePriceCents: 1200,
  },
  {
    id: randomUUID(),
    sku: 'TEA-001',
    name: 'Green tea',
    costPriceCents: 300,
    salePriceCents: 500,
  },
  {
    id: randomUUID(),
    sku: 'MUG-001',
    name: 'Ceramic mug',
    costPriceCents: 450,
    salePriceCents: 900,
  },
];

for (const product of products) {
  await prisma.product.upsert({
    where: { sku: product.sku },
    create: product,
    update: {
      name: product.name,
      costPriceCents: product.costPriceCents,
      salePriceCents: product.salePriceCents,
    },
  });
}

console.log(`Seeded ${products.length} products.`);
await prisma.$disconnect();
