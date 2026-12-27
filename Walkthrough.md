# Walkthrough — Build This Project From Scratch

A practical guide to rebuilding this catalog + orders API with **Hexagonal Architecture**, **DDD**, **NestJS**, and **Prisma + PostgreSQL (Neon)**.

> **The one rule that explains everything:** dependencies point **inward**.
> Domain knows nothing about Nest or Prisma. Use cases know only the domain.
> Controllers and databases are interchangeable plugs on the outside.

Read [README.md](README.md) for the reference map and [GLOSSARY.md](GLOSSARY.md) for the vocabulary.

---

## 1. What you are building

A small API with two modules:

- **Products** — catalog with SKUs, a Cost Price, a Sale Price, and the **Price Floor** rule (`salePrice >= costPrice`).
- **Orders** — an aggregate of order lines, each storing a **Price Snapshot** of the product price when it was added. Total quantity ≥ 10 gets a 5% **Bulk Discount**. Orders move `Draft → Placed → Cancelled`.

Money is handled as **dollar strings with two decimals** (`"12.50"`), exact at every layer.

### Prerequisites

- Node.js 24+, pnpm
- A Neon account and the Neon CLI (or any PostgreSQL with a connection string)
- NestJS CLI is optional (`pnpm dlx @nestjs/cli new ...`)

---

## 2. Project layout (the target)

```
src/
├── main.ts
├── app.module.ts
├── shared/                         # shared kernel — both modules use it
│   ├── domain/
│   │   ├── errors/                 # InvalidMoneyError, InvalidQuantityError
│   │   └── value-objects/          # Money, Quantity
│   └── infrastructure/
│       ├── config/env.validation.ts
│       └── prisma/                 # PrismaModule + PrismaService
│
├── products/
│   ├── products.module.ts          # composition root: binds port → adapter
│   ├── domain/                     # NO Nest imports here
│   │   ├── entities/product.ts
│   │   ├── value-objects/sku.ts
│   │   ├── errors/
│   │   └── repositories/product.repository.ts   # PORT
│   ├── application/use-case/       # one class per operation
│   └── infrastructure/adapters/
│       ├── primary/http/           # controllers, DTOs, response mappers, filters
│       └── secondary/              # in-memory + Prisma repositories & mappers
│
└── orders/
    ├── orders.module.ts
    ├── domain/
    │   ├── entities/order.ts       # aggregate root
    │   ├── entities/order-line.ts
    │   ├── services/bulk-discount-policy.ts
    │   ├── errors/
    │   └── repositories/order.repository.ts     # PORT
    ├── application/use-case/
    └── infrastructure/adapters/
        ├── primary/http/
        └── secondary/
```

**Import rule (check it in every PR):**

| Layer | May import |
|---|---|
| `domain/*` | nothing from other layers, never `@nestjs/*` or Prisma |
| `application/*` | `domain/*` + shared kernel |
| `infrastructure/*` | `domain/*`, `application/*`, Nest, Prisma |
| `*.module.ts` | ports and their adapters — the only place they meet |

---

## 3. Step 0 — Scaffold and configure

Use an **ESM** NestJS project with SWC + Vitest (fast tests, native `import`):

```powershell
pnpm dlx @nestjs/cli new NestJS-Hxg --package-manager pnpm --skip-git
cd NestJS-Hxg
pnpm add @nestjs/config class-validator class-transformer @prisma/client @prisma/adapter-neon rxjs reflect-metadata
pnpm add -D prisma vitest @swc/core unplugin-swc tsx dotenv
```

Key configuration choices in this repo:

- `package.json` → `"type": "module"`.
- Relative TS imports end in `.js` (ESM requirement): `import { Money } from '../../../shared/domain/value-objects/money.js'`.
- Scripts:

| Script | Purpose |
|---|---|
| `pnpm test` | Unit tests (`src/**/*.spec.ts`) — no Nest, no DB |
| `pnpm test:int` | Integration tests against the test DB |
| `pnpm test:e2e` | End-to-end HTTP tests against the real app |
| `pnpm db:generate` | Regenerate Prisma Client into `src/generated/prisma` |
| `pnpm db:deploy` / `pnpm db:deploy:test` | Apply migrations to app / test branch |
| `pnpm db:seed` | Insert sample products |

**Best practice:** keep the domain free of dependencies. It should be possible to test it in milliseconds with plain Vitest.

---

## 4. Step 1 — Shared kernel

Tiny, dependency-free building blocks both modules need.

### Errors

Plain `Error` subclasses with stable `name`s, e.g. `InvalidMoneyError`, `InvalidQuantityError`. The HTTP layer later maps them to status codes; the domain never knows about HTTP.

### `Money` — dollars as exact decimal strings

Requirements:
- Created from a dollar string: `"12"`, `"12.5"`, `"12.50"` → valid. `"-1"`, `"12.345"`, `"$12.50"`, numbers → `InvalidMoneyError`.
- Rendered with exactly two decimals: `toDollars()` → `"12.50"`.
- Never drifts: store an integer count of hundredths privately (implementation detail) so `add`, `subtract`, `multiplyBy`, and `percent` (rounded half-up to the cent) are exact.

```ts
const price = Money.fromDollars('12.50');
price.multiplyBy(10).toDollars(); // "125.00"
price.percent(5).toDollars();     // "0.63" (5% of 12.50 = 0.625 → half-up)
```

### `Quantity`

A whole number 1..999. `add()` past 999 throws `InvalidQuantityError`.

**Why a shared kernel?** Both modules price/quantity things. Keep it minimal — if only one module uses it, put it in that module's domain.

Write unit tests first (`money.spec.ts`, `quantity.spec.ts`) and run `pnpm test`.

---

## 5. Step 2 — Products domain (the inside)

Order: **errors → value objects → entities → ports**. No Nest imports anywhere.

1. **`Sku` value object** — trims, uppercases, validates `^[A-Z0-9-]{3,20}$`; invalid → `InvalidSkuError`.
2. **`Product` entity** — id, `Sku`, name (trimmed, non-empty → `InvalidProductNameError`), `costPrice: Money`, private `salePrice: Money`.
   - Constructor and `changePrice(newPrice)` enforce the **Price Floor**: `salePrice < costPrice` → `PriceFloorViolationError`.
   - Only `changePrice()` can mutate the price.
3. **`ProductRepository` port** — an `abstract class` (used both as a TypeScript contract and as a Nest DI token):

```ts
export abstract class ProductRepository {
  abstract findById(id: string): Promise<Product | null>;
  abstract findBySku(sku: Sku): Promise<Product | null>;
  abstract findAll(): Promise<Product[]>;
  abstract save(product: Product): Promise<void>;
  abstract delete(id: string): Promise<void>;
}
```

Test the entity purely (`product.spec.ts`): price floor, equal prices, price changes, name trimming.

---

## 6. Step 3 — Products use cases

One class per operation in `application/use-case/`, decorated with `@Injectable()`, depending **only** on ports:

| Use case | Does |
|---|---|
| `CreateProductUseCase` | Checks SKU uniqueness via `findBySku`, builds `Product` with a `randomUUID()`, saves |
| `GetProductUseCase` / `ListProductsUseCase` | Read |
| `ChangePriceUseCase` | Loads product, calls `product.changePrice(...)`, saves |
| `DeleteProductUseCase` | Deletes |

Commands carry plain data (strings), e.g. `{ name, sku, costPrice, salePrice }`; the use case converts with `Money.fromDollars(...)`.

**Best practice:** test use cases with a hand-written in-memory fake implementing the port (`use-cases.spec.ts`). If a use case is hard to test without Nest or a DB, a layer collapsed.

---

## 7. Step 4 — Orders domain

1. **`OrderLine`** — entity *inside* the `Order` aggregate: `productId`, `productName`, `unitPrice: Money` (the **Price Snapshot**), `quantity`.
   - `lineAmount() = unitPrice.multiplyBy(quantity)`.
   - `withQuantity()` returns a new line keeping the original snapshot.
2. **`Order` aggregate root** — owns status and lines; every change goes through it:
   - `addLine(snapshot, quantity)`: only in `Draft`. Same product again → merge quantity, **keep original price snapshot**. New product → new line.
   - `removeLine(productId)`: only in `Draft`.
   - `place()`: only `Draft`, requires ≥ 1 line → `Placed`.
   - `cancel()`: from `Draft` or `Placed`, never twice → `Cancelled`.
   - `totals(policy)`: `subtotal` (sum of line amounts), `discount` (from policy), `total`. Derived, never stored.
3. **`BulkDiscountPolicy`** — domain service (`domain/services/`): total quantity ≥ 10 → `subtotal.percent(5)`; otherwise `Money.zero()`. It lives in a service because it needs all lines, not one.
4. **`OrderRepository` port** — saves/loads the whole aggregate: `findById`, `findAll`, `save(order)`.

**Why pass a `ProductSnapshot` into `addLine`?** The domain must not call another module's repository. The *use case* fetches the product through the `ProductRepository` port and hands the snapshot to the aggregate.

Test the aggregate purely (`order.spec.ts`, `bulk-discount-policy.spec.ts`): transitions, merge behaviour, snapshot immutability, totals, rounding.

---

## 8. Step 5 — Orders use cases

`CreateOrderUseCase`, `AddOrderLineUseCase`, `RemoveOrderLineUseCase`, `PlaceOrderUseCase`, `CancelOrderUseCase`, `GetOrderUseCase`, `ListOrdersUseCase`.

`AddOrderLineUseCase` shows cross-module orchestration:

```ts
const order = await this.orders.findById(command.orderId);
if (!order) throw new OrderNotFoundError(command.orderId);
const product = await this.products.findById(command.productId);
if (!product) throw new ProductNotFoundError(command.productId);

order.addLine(
  { productId: product.id, productName: product.name, unitPrice: product.salePrice },
  new Quantity(command.quantity),
);
await this.orders.save(order);
return order;
```

It depends on the **`ProductRepository` port**, not on the products module's infrastructure.

---

## 9. Step 6 — Persistence adapter (Prisma + PostgreSQL)

This is the only place that knows about tables.

### 1. Schema (`prisma/schema.prisma`)

```prisma
model Product {
  id        String  @id
  sku       String  @unique
  name      String
  costPrice Decimal @db.Decimal(10, 2)
  salePrice Decimal @db.Decimal(10, 2)
  @@map("products")
}

model Order {
  id           String      @id
  customerName String
  status       OrderStatus
  lines        OrderLine[]
  @@map("orders")
}

model OrderLine {
  orderId     String
  productId   String
  productName String
  unitPrice   Decimal @db.Decimal(10, 2)
  quantity    Int
  order       Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  @@id([orderId, productId])   // one line per product per order
  @@map("order_lines")
}
```

Note: prices are `DECIMAL(10,2)` (not float), uniqueness on `sku` is enforced by the DB too, and totals are **not** columns.

### 2. Setup Neon

```powershell
neon init -y --org-id <org> --project-id <project> --branch production --services postgres
neon deploy
neon branches create --name test
neon env pull --branch test --file .env.test.local --env DATABASE_URL --env DATABASE_URL_UNPOOLED
```

`.env.local` holds app/DB URLs; `.env.test.local` holds the test branch. Never point tests at production.

### 3. Mappers — rows ↔ domain

Keep Prisma types strictly inside `secondary/prisma/`:

- `toProductDomain(row)` → `new Product({ ..., costPrice: Money.fromDollars(row.costPrice.toFixed(2)) })`
- `toProductPersistence(product)` → `{ ..., costPrice: product.costPrice.toDollars() }` (Prisma accepts decimal strings for `Decimal` columns)

Same for `order.mapper.ts`. The repository (`PrismaProductRepository`, `PrismaOrderRepository`) only calls Prisma and delegates conversion to the mappers.

For an aggregate, `PrismaOrderRepository.save()` upserts the order, deletes its lines, and re-inserts them inside one `$transaction`, so an order is never half-saved.

### 4. In-memory adapters

Also implement the ports with `Map`s (`in-memory-product.repository.ts`, `in-memory-order.repository.ts`). They prove the swap works and let you run the app with no database.

### 5. `PrismaService` + config validation

- `PrismaService` builds a single client lazily with `@prisma/adapter-neon` from `DATABASE_URL`, and disconnects on shutdown.
- `validateEnv()` (`shared/infrastructure/config/env.validation.ts`) checks `PORT`, `PERSISTENCE_DRIVER` (`prisma` | `memory`), and requires `DATABASE_URL` unless `memory`. Invalid config fails fast at boot.

### 6. Generate, migrate, seed

```powershell
pnpm db:generate
pnpm db:deploy            # or: prisma migrate dev --name init in development
pnpm db:seed
```

`prisma/seed.ts` inserts sample products with dollar strings.

---

## 10. Step 7 — HTTP adapters (primary)

Thin translation only: HTTP ↔ use case.

1. **Request DTOs** with `class-validator` — shape only:
   - money: `@IsString()` + `@Matches(/^\d+(\.\d{1,2})?$/)` → malformed payloads are `400`.
   - The domain still re-validates via `Money.fromDollars` (`InvalidMoneyError` → `422`).
2. **Response mappers** (`product.response.ts`, `order.response.ts`) — flatten entities to JSON-safe data: `Money.toDollars()` → `"12.50"`; derive line amounts and totals here.
3. **Exception filters** — per module (`ProductsExceptionFilter`, `OrdersExceptionFilter`) map domain errors to HTTP:
   - not found → `404`
   - invalid state transition → `409`
   - other domain rule violations → `422`

   The domain throws its own errors; it never imports `HttpException`.
4. **Controllers** — one method per use case, no business rules. Example:

```ts
@Post()
async create(@Body() dto: CreateProductDto) {
  const product = await this.createProduct.execute(dto);
  return toProductResponse(product);
}
```

5. **Global validation pipe** registered via `APP_PIPE` in `AppModule` (not `main.ts`) so e2e tests get the same validation.

---

## 11. Step 8 — Composition root and wiring

Each feature module is the only place where a port and its adapters meet:

```ts
{
  provide: ProductRepository,
  inject: [ConfigService, PrismaService],
  useFactory: (config: ConfigService, prisma: PrismaService): ProductRepository =>
    config.get<PersistenceDriver>('PERSISTENCE_DRIVER') === 'memory'
      ? new InMemoryProductRepository()
      : new PrismaProductRepository(prisma.client),
}
```

- `ProductsModule` exports `ProductRepository`; `OrdersModule` imports `ProductsModule` — orders read products only through the port.
- All use cases are providers in their module.
- `AppModule` loads config (`validate: validateEnv`), imports both modules, registers `APP_PIPE`.
- `main.ts` only boots Nest, enables shutdown hooks, and listens on `PORT`.

---

## 12. Step 9 — Testing tiers

| Tier | Command | Needs | Proves |
|---|---|---|---|
| Unit | `pnpm test` | nothing | Domain rules, value objects, use cases with fake ports (fast, < 1s) |
| Integration | `pnpm test:int` | `TEST_DATABASE_URL` migrated | Prisma mappers/repositories round-trip entities, DB constraints |
| E2E | `pnpm test:e2e` | `TEST_DATABASE_URL` migrated | Real `AppModule` + HTTP status codes, JSON shapes, price snapshots, discounts |

Test helpers (`test/support/`):
- `test-database.ts` resolves only the test branch URL and truncates tables between tests.
- `test-app.ts` sets `DATABASE_URL` to the test branch and boots the real `AppModule`.

Prepare and run the DB-backed tiers:

```powershell
pnpm db:deploy:test
pnpm test:int
pnpm test:e2e
```

**Best practice:** test behaviour through the public surface (use cases / HTTP), not private methods. Add a new rule → add a failing test at the lowest tier that can observe it.

---

## 13. Step 10 — Run it

```powershell
# With Neon + Prisma
pnpm install
pnpm db:generate
pnpm db:deploy
pnpm db:seed
pnpm start:dev

# Without any database (in-memory adapters)
$env:PERSISTENCE_DRIVER = 'memory'
pnpm start:dev
```

Quick example:

```powershell
$p = Invoke-RestMethod -Method Post http://localhost:3000/products -ContentType application/json `
  -Body '{"name":"Coffee beans","sku":"COF-001","costPrice":"8.00","salePrice":"12.50"}'
$o = Invoke-RestMethod -Method Post http://localhost:3000/orders -ContentType application/json `
  -Body '{"customerName":"Ada Lovelace"}'
Invoke-RestMethod -Method Post "http://localhost:3000/orders/$($o.id)/lines" -ContentType application/json `
  -Body "{`"productId`":`"$($p.id)`",`"quantity`":10}"
# → lineAmount "125.00", subtotal "125.00", discount "6.25", total "118.75"
```

The full HTTP contract is in [README.md](README.md) §2.

---

## 14. Best practices checklist

- **Start inside-out:** errors → value objects → entities → ports → use cases → adapters → modules → HTTP.
- **Domain first, no frameworks.** If `domain/` imports `@nestjs/*` or Prisma, the architecture broke.
- **Ports are abstract classes** owned by the domain; adapters live outside and implement them.
- **One use case per operation**, depending only on ports; commands carry primitives.
- **Aggregate boundaries:** all changes to `Order` and its lines go through `Order`.
- **Value objects validate at construction** (`Sku`, `Money`, `Quantity`) so entities only see valid values.
- **Money:** dollar strings at the edges and `DECIMAL(10,2)` in the DB; exact arithmetic inside `Money`. Never use floats for money.
- **Keep persistence types contained:** Prisma `Decimal`, rows and mappers stay inside `secondary/prisma/`.
- **Errors are part of the domain language:** throw domain errors; map them to HTTP in exception filters.
- **DTOs validate shape, domain validates meaning.**
- **Config validated at boot**; fail fast on invalid `PERSISTENCE_DRIVER`, missing `DATABASE_URL`, bad `PORT`.
- **Tests by tier:** pure domain/use-case tests for speed, integration for persistence, thin e2e for the real wiring.
- **Document decisions:** [docs/adr/](docs/adr/) records why (price snapshots, dollar money, Prisma behind ports); [GLOSSARY.md](GLOSSARY.md) fixes the vocabulary.

---

## 15. Common mistakes to avoid

| Mistake | Why it hurts |
|---|---|
| Calling Prisma/repository from an entity | Domain depends on infrastructure; untestable without DB |
| Putting business rules in the controller | Bypassed by any other adapter; rules live in domain/use cases |
| `import { PrismaClient }` inside `domain/` or `application/` | Dependency rule broken |
| Storing totals in the DB | Duplicated state can drift; derive them (`Order.totals`) |
| Reading the live product price for an order | Draft orders reprice silently; snapshot instead |
| Using `number` for dollars | Floating-point drift; use `Money` and decimal strings |
| Skipping config validation | Misconfiguration surfaces as runtime errors instead of boot failure |
| Only testing e2e | Slow feedback and pushes logic into the wrong layer |

---

*Reference implementation files: `src/shared/domain/value-objects/money.ts`, `src/products/domain/entities/product.ts`, `src/orders/domain/entities/order.ts`, `src/orders/domain/services/bulk-discount-policy.ts`, `src/products/products.module.ts`, `test/support/test-app.ts`.*
