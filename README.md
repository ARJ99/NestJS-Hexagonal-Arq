# Building a Hexagonal + DDD NestJS Project From Scratch

A learning vehicle for hexagonal architecture and Domain-Driven Design in
NestJS: a small product catalog and ordering app whose business rules live in a
framework-independent domain layer, persisted through **Prisma ORM on Neon
PostgreSQL**, behind repository ports you can swap for in-memory adapters.

> The golden rule that explains the whole order: **dependencies point inward**.
> You build inside-out: shared kernel and domain first (they depend on nothing
> outside), then application (depends on domain), then infrastructure and
> presentation (depend on both), and finally the wiring that connects them.

Domain vocabulary lives in [GLOSSARY.md](GLOSSARY.md). The decisions worth
remembering are in [docs/adr/](docs/adr/).

---

## 0. The map you are building toward

```
src/
├── main.ts                                     ← bootstrap (last thing you touch)
├── app.module.ts                               ← config + root module
├── generated/prisma/                           ← Prisma Client (gitignored; pnpm db:generate)
│
├── shared/                                     ← shared kernel: what both modules need
│   ├── domain/
│   │   ├── errors/                             ← InvalidMoneyError, InvalidQuantityError
│   │   └── value-objects/                      ← Money, Quantity
│   └── infrastructure/
│       ├── config/env.validation.ts            ← typed, validated environment
│       └── prisma/                             ← PrismaModule + PrismaService (one client)
│
├── products/                                   ← feature module: the catalog
│   ├── products.module.ts                      ← the wiring: binds ProductRepository port
│   ├── domain/                                 ← THE INSIDE. No Nest imports. Ever.
│   │   ├── entities/product.ts                 ← Product + Price Floor invariant
│   │   ├── value-objects/sku.ts                ← Sku (unique business code)
│   │   ├── errors/                             ← domain vocabulary for failure
│   │   └── repositories/product.repository.ts  ← THE PORT (abstract class)
│   ├── application/
│   │   └── use-case/                           ← create, get, list, change-price, delete
│   └── infrastructure/
│       └── adapters/
│           ├── primary/http/                   ← DRIVING adapter: controller, DTOs, mapper, filter
│           └── secondary/                      ← DRIVEN adapters: in-memory + prisma/
│               └── prisma/                     ← PrismaProductRepository + ProductRow mapper
│
└── orders/                                     ← feature module: ordering
    ├── orders.module.ts
    ├── domain/
    │   ├── entities/order.ts                   ← Order aggregate root + OrderStatus
    │   ├── entities/order-line.ts              ← OrderLine entity (inside the aggregate)
    │   ├── services/                           ← DiscountPolicy + BulkDiscountPolicy
    │   ├── errors/
    │   └── repositories/order.repository.ts    ← OrderRepository port
    ├── application/
    │   └── use-case/                           ← create, add/remove line, place, cancel, get, list
    └── infrastructure/
        └── adapters/
            ├── primary/http/                   ← OrdersController, DTOs, mapper, filter
            └── secondary/                      ← InMemoryOrderRepository + prisma/
```

Arrows of import (the dependency rule made concrete):

- `domain/*` imports **nothing** from other layers, and never `@nestjs/*`
- `application/*` imports `domain/*` (and the shared kernel) only
- `infrastructure/*` imports `domain/*` and `application/*` (to *implement* ports)
- `primary/http/*` imports `application/*` and `domain/*` (to *call* use cases, *map* errors)
- only `*.module.ts` mentions both a port and its adapters — that's where they meet
- `orders` reads products only through the `ProductRepository` port exported by `ProductsModule`

### Which DDD building block lives where

| Building block | Folder | In this repo |
|---|---|---|
| Value Object | `<module>/domain/value-objects/` | `Money`, `Quantity` (shared), `Sku` (products) |
| Entity | `<module>/domain/entities/` | `Product`, `OrderLine` |
| Aggregate root | `<module>/domain/entities/` | `Order` (guards all changes to itself and its lines) |
| Domain service | `<module>/domain/services/` | `BulkDiscountPolicy` (needs the whole set of lines) |
| Domain error | `<module>/domain/errors/` | `PriceFloorViolationError`, `InvalidOrderStateError`, … |
| Repository port | `<module>/domain/repositories/` | `ProductRepository`, `OrderRepository` (abstract classes) |
| Use case | `<module>/application/use-case/` | one class per operation, `@Injectable()` |
| Primary adapter | `<module>/infrastructure/adapters/primary/http/` | controllers, request DTOs, response mappers, exception filters |
| Secondary adapter | `<module>/infrastructure/adapters/secondary/` | in-memory repositories + Prisma repositories |
| Persistence mapper | `.../secondary/prisma/*.mapper.ts` | Prisma row ↔ domain entity |
| Composition root | `<module>/<module>.module.ts` | `{ provide: Port, useFactory: ... Adapter }` |
| Config | `shared/infrastructure/config/` | env schema validation at boot |

---

## 1. Domain rules this repo demonstrates

**Shared kernel**
- `Money` — a non-negative USD amount with two decimal places, created from and
  rendered as dollar strings (`"12.50"`). Keeps exact fixed-point arithmetic
  internally, so sums and percentages never drift. `add`, `subtract`,
  `multiplyBy`, `percent` (rounded half-up to the cent), `lessThan`, `equals`.
- `Quantity` — whole number 1..999; adding past 999 throws `InvalidQuantityError`.

**Products**
- `Sku` — trimmed and uppercased, `^[A-Z0-9-]{3,20}$`; unique across the catalog
  (checked in `CreateProductUseCase` via `findBySku`, enforced again by a unique
  index in PostgreSQL).
- **Price Floor** — `Sale Price ≥ Cost Price`, enforced in `Product`'s
  constructor and in `changePrice()`.
- Name is a plain non-empty string (trimmed); invalid values throw domain errors.

**Orders**
- `Order` is the aggregate root; its `OrderStatus` is `Draft → Placed → Cancelled`.
- `OrderLine` holds a **Price Snapshot**: the product's sale price when the line
  was added. Later catalog price changes never move an existing line's price.
- One line per product: adding the same product again raises that line's
  quantity (keeping its original snapshot).
- Lines can only be added/removed in `Draft`. `place()` requires at least one
  line. `cancel()` works from `Draft` or `Placed`, never twice.
- **Bulk Discount** (`BulkDiscountPolicy` domain service): total quantity ≥ 10
  across the order → 5% off the subtotal, rounded half-up to the cent.
- `Subtotal`, `Discount` and `Total` are derived by `Order.totals(policy)` and
  never stored in the database.

All vocabulary (Order, Order Line, Price Snapshot, Draft/Placed/Cancelled,
Subtotal, Discount, Total, SKU, …) is defined in [GLOSSARY.md](GLOSSARY.md).

---

## 2. HTTP API

All money travels as **dollar strings with up to two decimals** (`"12.50"`,
`"8"`, `"12.5"`); responses always use exactly two decimals. Malformed values
(e.g. `"12.555"`, `"$12.50"`, numbers) are rejected with `400`. The database
stores the same values in `DECIMAL(10,2)` columns.

### Products

| Method | Route | Success | Errors |
|---|---|---|---|
| `POST` | `/products` `{ name, sku, costPrice, salePrice }` | `201` Product | `400` malformed payload · `409` `SkuAlreadyExistsError` · `422` `InvalidSkuError`, `InvalidProductNameError`, `InvalidMoneyError`, `PriceFloorViolationError` |
| `GET` | `/products` | `200` Product[] | — |
| `GET` | `/products/:id` | `200` Product | `404` `ProductNotFoundError` |
| `PATCH` | `/products/:id/price` `{ newPrice }` | `200` Product | `404` · `422` `PriceFloorViolationError`, `InvalidMoneyError` |
| `DELETE` | `/products/:id` | `204` | `404` |

Product response: `{ id, sku, name, costPrice, salePrice }` (dollar strings, e.g. `"8.00"`, `"12.00"`).

### Orders

| Method | Route | Success | Errors |
|---|---|---|---|
| `POST` | `/orders` `{ customerName }` | `201` Order (Draft) | `422` `InvalidCustomerNameError` |
| `GET` | `/orders` | `200` Order[] | — |
| `GET` | `/orders/:id` | `200` Order | `404` `OrderNotFoundError` |
| `POST` | `/orders/:id/lines` `{ productId, quantity }` | `201` Order | `404` `OrderNotFoundError`/`ProductNotFoundError` · `409` `InvalidOrderStateError` · `422` `InvalidQuantityError` |
| `DELETE` | `/orders/:id/lines/:productId` | `200` Order | `404` · `409` `InvalidOrderStateError` |
| `POST` | `/orders/:id/place` | `200` Order | `404` · `409` `InvalidOrderStateError` · `422` `OrderHasNoLinesError` |
| `POST` | `/orders/:id/cancel` | `200` Order | `404` · `409` `InvalidOrderStateError` |

Order response:

```json
{
  "id": "…",
  "customerName": "Ada Lovelace",
  "status": "Draft",
  "lines": [
    {
      "productId": "…",
      "productName": "Coffee beans",
      "unitPrice": "12.00",
      "quantity": 10,
      "lineAmount": "120.00"
    }
  ],
  "subtotal": "120.00",
  "discount": "6.00",
  "total": "114.00"
}
```

Status codes are chosen in each module's exception filter — the domain only
throws its own errors (`ProductsExceptionFilter`, `OrdersExceptionFilter`).

---

## 3. Persistence: Prisma + Neon behind ports

- **Ports** are abstract classes in `domain/repositories/` — runtime tokens for
  Nest DI *and* compile-time contracts.
- **Secondary adapters**:
  - `infrastructure/adapters/secondary/prisma/` — `PrismaProductRepository`,
    `PrismaOrderRepository` and their row ↔ entity mappers. This folder (and
    `prisma/schema.prisma`) is the only place that knows tables and columns.
  - `infrastructure/adapters/secondary/in-memory-*.repository.ts` — zero-setup
    adapters kept so the binding swap stays visible.
- **The binding** happens in each module's `useFactory`:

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

`PERSISTENCE_DRIVER` is validated at boot (see
`shared/infrastructure/config/env.validation.ts`); any other value fails startup.
Switch to `memory` to run the whole app without a database.

### Environment variables

| Variable | Used by | Meaning |
|---|---|---|
| `DATABASE_URL` | app runtime, Prisma seed | Pooled Neon connection string (`-pooler` host) |
| `DATABASE_URL_UNPOOLED` | Prisma Migrate | Direct connection for schema changes |
| `TEST_DATABASE_URL` | integration + e2e tests | Connection string of the Neon **test** branch |
| `PERSISTENCE_DRIVER` | app | `prisma` (default) or `memory` |
| `PORT` | `main.ts` | HTTP port, default `3000` |

Copy `.env.example` to `.env.local` if you set values by hand. `.env.local` and
`.env` are gitignored.

### Neon setup

Requires the Neon CLI (`npm i -g neon@latest`) and a Neon account.

```powershell
neon init -y --org-id <your-org-id> --project-id <your-project-id> --branch production --services postgres
neon deploy
```

`neon init` links the project, adds `@neon/config` and `@neon/env`, creates
`neon.ts` (commit it), and pulls the production branch's connection strings into
`.env.local` (or `.env` if that file exists). `neon deploy` applies the policy
in `neon.ts` to the branch; `neon config plan` previews it. Create a separate
branch for tests and point `TEST_DATABASE_URL` at it — tests truncate tables:

```powershell
neon branches create --name test
neon env pull --branch test --file .env.test.local --env DATABASE_URL --env DATABASE_URL_UNPOOLED
pnpm db:deploy:test
```

`.env.test.local` is gitignored and holds the test branch's connection strings;
tests read it and never fall back to the production `DATABASE_URL`.

### Prisma commands

| Command | What it does |
|---|---|
| `pnpm db:generate` | Generate `src/generated/prisma` from `prisma/schema.prisma` |
| `pnpm db:migrate` | Create + apply a migration in development (`prisma migrate dev`) |
| `pnpm db:deploy` | Apply existing migrations (`prisma migrate deploy`) — run on Neon and on the test branch |
| `pnpm db:seed` | Insert three sample products (`tsx prisma/seed.ts`) |

`prisma7.config.ts` loads `.env.local` then `.env` and uses
`DATABASE_URL_UNPOOLED` for migrations. The app uses `@prisma/adapter-neon`
with the pooled `DATABASE_URL`.

Schema (`prisma/schema.prisma`): `products` (unique `sku`), `orders` (enum
`status`), `order_lines` (composite primary key `(orderId, productId)`,
`ON DELETE CASCADE` from `orders`). Money columns (`costPrice`, `salePrice`,
`unitPrice`) are `DECIMAL(10,2)` and hold dollar amounts. Totals are not
columns — they are derived from lines by the domain.

> The single init migration defines the dollar schema. A database created
> before prices became `DECIMAL(10,2)` must be reset once (drop schema, then
> `pnpm db:deploy`); migration history is not backfilled.

---

## 4. Running the app

```powershell
# with Neon + Prisma (default)
pnpm install
pnpm db:generate
pnpm db:deploy
pnpm db:seed
pnpm start:dev

# without any database: in-memory adapters
$env:PERSISTENCE_DRIVER = 'memory'
pnpm start:dev
```

---

## 5. Testing tiers

Three tiers, from fastest to most real:

| Command | Tier | What it needs | What it proves |
|---|---|---|---|
| `pnpm test` | Unit (`src/**/*.spec.ts`) | nothing | Domain invariants, value objects, use cases with hand-rolled fakes. No Nest, no DB, sub-second. |
| `pnpm test:int` | Integration (`test/integration/**/*.int-spec.ts`) | `TEST_DATABASE_URL` with migrations applied | Prisma repositories and mappers round-trip domain entities, unique constraints, aggregate saves. |
| `pnpm test:e2e` | End-to-end (`test/**/*.e2e-spec.ts`) | `TEST_DATABASE_URL` with migrations applied | Real `AppModule` wired to Prisma, HTTP routes, status codes, JSON shapes, Price Snapshot and Bulk Discount end to end. |

Integration and e2e tests share `test/support/test-database.ts`: they read
`TEST_DATABASE_URL`, truncate `order_lines`, `orders`, `products` between tests,
and `test/support/test-app.ts` boots `AppModule` with `DATABASE_URL` pointed at
the test branch (never the production branch). If `TEST_DATABASE_URL` is
missing they fail immediately with a clear message.

Apply migrations to the test branch, then run the DB-backed tiers:

```powershell
pnpm db:deploy:test
pnpm test:int
pnpm test:e2e
```

(`TEST_DATABASE_URL` can also be set explicitly; it takes precedence over
`.env.test.local`.)

The framework-independence proof is still `pnpm test`: if `domain/` ever imports
`@nestjs/*` or a use case needs Nest to run, the architecture has broken.

---

## 6. Build order recap (why this order works)

| # | Create | Depends on | Why now |
|---|---|---|---|
| 1 | Shared kernel: `Money`, `Quantity` + their errors | nothing | every module prices things in dollars and counts units |
| 2 | `domain/errors/*` | nothing | entities will throw them |
| 3 | `domain/value-objects/*` (`Sku`) | errors | entities are built from valid values |
| 4 | `domain/entities/product.ts` | errors, VOs | the heart: Price Floor lives here |
| 5 | `domain/repositories/product.repository.ts` | entity, `Sku` | the port the app asks for |
| 6 | `application/use-case/*` + fakes spec | domain | orchestration, `@Injectable()` on all |
| 7 | `orders/domain/*`: `OrderLine`, `Order`, `BulkDiscountPolicy`, errors, port | shared kernel | the aggregate and the cross-line rule |
| 8 | `orders/application/use-case/*` + fakes spec | orders domain, `ProductRepository` port | orchestration across two modules |
| 9 | `infrastructure/adapters/secondary/*` (in-memory + Prisma + mappers) | ports | satisfy the contracts |
| 10 | `prisma/schema.prisma`, `prisma7.config.ts`, migrations, seed | domain ids/fields only | persistence shape |
| 11 | `infrastructure/adapters/primary/http/*` (DTOs, mappers, filters, controllers) | use cases, domain errors | HTTP → use case |
| 12 | `*.module.ts`, `app.module.ts`, `main.ts` | everything | the single meeting point + config |
| 13 | Tests: unit → integration → e2e | all | prove each tier |

## New project checklist

1. Scaffold + ESM/SWC/Vitest config.
2. One module per bounded context (feature); inside: `domain/ application/ infrastructure/adapters/{primary,secondary}/`.
3. Decide what genuinely belongs in a shared kernel (`Money`, `Quantity`) — keep it tiny and dependency-free.
4. Domain first: errors → value objects → entities → aggregate → domain services → ports. No `@nestjs/*` imports.
5. Test the domain pure. Red → green.
6. One use case per operation, `@Injectable()`, depending only on ports.
7. Adapters implementing each port, keeping rows and mappers strictly inside the secondary adapter; bind port → adapter in the module by config.
8. Presentation: DTOs (shape), response mappers (entity → JSON), per-module exception filter (domain error → HTTP status).
9. Persistence: Prisma schema + migrations, dedicated test branch, typed env validation at boot.
10. Thin e2e against the real module and real database.

**Smell test**: if `domain/` imports `@nestjs/*`, a layer collapsed.
If you can't unit-test a use case without booting Nest or a database, a layer collapsed.
If a Prisma row type appears outside `infrastructure/adapters/secondary/`, the dependency rule is broken.
