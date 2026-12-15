# Building a Hexagonal + DDD NestJS Project From Scratch

A step-by-step walkthrough of how this project was built, in the exact order you'd
build a new one. Each step shows the file path, the essential code, and — most
importantly — **how it hooks into the other files**.

> The golden rule that explains the whole order: **dependencies point inward**.
> You build inside-out: domain first (depends on nothing), then application
> (depends on domain), then infrastructure and presentation (depend on both),
> and finally the wiring that connects them.

## 0. The map you are building toward

```
src/
├── main.ts                                  ← bootstrap (last thing you touch)
├── app.module.ts                            ← root module: imports feature modules
└── products/                                ← one folder per feature (bounded context)
    ├── products.module.ts                   ← the wiring: binds port → adapter
    ├── domain/                              ← THE INSIDE. No Nest imports. Ever.
    │   ├── entities/product.ts              ← the thing + its invariants
    │   ├── errors/                          ← domain vocabulary for failure
    │   ├── repositories/product.repository.ts  ← THE PORT (abstract class)
    │   ├── value-objects/                   ← (empty for now: Money would live here)
    │   └── services/                        ← (empty: logic spanning several entities)
    ├── application/                         ← orchestration. Nest's @Injectable only.
    │   ├── use-case/create-product.use-case.ts (+ get, list, change, delete)
    │   └── dto/                             ← commands (input shapes) for use cases
    ├── infrastructure/                      ← ADAPTERS. Knows the outside world.
    │   └── adapters/secondary/in-memory-product.repository.ts
    └── presentation/                        ← HTTP in Nest's dialect
        ├── controllers/products.controller.ts
        ├── controllers/products-exception.filter.ts
        ├── dto/create-product.dto.ts (+ change-price.dto.ts)
        └── product.response.ts              ← domain entity → JSON shape
```

Arrows of import (the dependency rule made concrete):

- `domain/*` imports **nothing** from other layers, and never `@nestjs/*`
- `application/*` imports `domain/*` only
- `infrastructure/*` imports `domain/*` and `application/*` (to *implement* the port)
- `presentation/*` imports `application/*` and `domain/*` (to *call* use cases, *map* errors)
- only `products.module.ts` mentions both sides at once — that's where they meet

---

## Phase 0 — Scaffold and tooling (once per project)

```powershell
nest new my-app
pnpm remove jest ts-jest @types/jest
pnpm add -D vitest unplugin-swc @swc/core
pnpm add class-validator class-transformer
```

Config files at the root (Nest 12's packages are **ESM-only**, so the project must be ESM too):

| File | Why it exists |
|---|---|
| `package.json` → `"type": "module"` | makes Node treat `.js` as ESM; required by Nest 12 packages |
| `.swcrc` | `legacyDecorator: true`, `decoratorMetadata: true` — SWC replaces TypeScript's `emitDecoratorMetadata`, which esbuild can't do; without it Nest's DI is blind |
| `vitest.config.ts` | unit tests (`src/**/*.spec.ts`), `globals: true`, `swc.vite()` plugin |
| `vitest.config.e2e.ts` | same, but `include: ['test/**/*.e2e-spec.ts']` |
| `tsconfig.json` → `"types": ["vitest/globals", "node"]` | tells TS the test globals exist |

One ESM habit from here on: **every relative import ends in `.js`**
(`import { Product } from './product.js'`) — you import the *compiled* name;
TypeScript maps it back to `.ts`.

---

## Phase 1 — Domain layer (build first: it depends on nothing)

Create the folder skeleton with `.gitkeep` in the folders you don't fill yet
(`value-objects/`, `services/`) so the intended structure is visible in git.

### Step 1.1 — `src/products/domain/errors/price-floor-violation.error.ts`

Errors first: the entity (next step) will *throw* them, and they are part of the
entity's public contract.

```ts
export class PriceFloorViolationError extends Error {
  constructor(salePrice: number, costPrice: number) {
    super(`Sale price ${salePrice} cannot go below the cost price ${costPrice}.`);
    this.name = 'PriceFloorViolationError';
  }
}
```

### Step 1.2 — `src/products/domain/entities/product.ts`

The entity owns the invariant (**Price Floor**: `salePrice ≥ costPrice`).
Hooks: it imports **only** the error from step 1.1.

```ts
import { PriceFloorViolationError } from '../errors/price-floor-violation.error.js';

export class Product {
  readonly id: string;
  readonly name: string;
  readonly costPrice: number;
  private _salePrice: number;          // private: the invariant has no back door

  constructor(props: ProductProps) {
    Product.assertPriceFloor(props.salePrice, props.costPrice);  // gate at birth
    this.id = props.id;
    this.name = props.name;
    this.costPrice = props.costPrice;
    this._salePrice = props.salePrice;
  }

  get salePrice(): number { return this._salePrice; }

  changePrice(newSalePrice: number): void {
    Product.assertPriceFloor(newSalePrice, this.costPrice);      // gate on change
    this._salePrice = newSalePrice;
  }

  private static assertPriceFloor(salePrice: number, costPrice: number): void {
    if (salePrice < costPrice) throw new PriceFloorViolationError(salePrice, costPrice);
  }
}
```

**Why a getter, not a public field**: `JSON.stringify` only serializes *own*
properties, and a getter lives on the prototype — so the raw entity is not
directly JSON-safe. That's intentional: it forces the presentation layer to map
(Phase 5) instead of leaking entities over HTTP.

### Step 1.3 — `src/products/domain/errors/product-not-found.error.ts`

Vocabulary for "this product does not exist" — true regardless of HTTP or storage.

### Step 1.4 — `src/products/domain/repositories/product.repository.ts` — **THE PORT**

What persistence *must* offer, stated in domain language. Hooks: imports the
entity from step 1.2; nothing else will import it except adapters (Phase 4)
and Nest's DI (Phase 6).

```ts
import { Product } from '../entities/product.js';

export abstract class ProductRepository {
  abstract findById(id: string): Promise<Product | null>;
  abstract findAll(): Promise<Product[]>;
  abstract save(product: Product): Promise<void>;
  abstract delete(id: string): Promise<void>;
}
```

> **Why an abstract class and not an `interface`?** Interfaces are erased at
> compile time; Nest's DI container needs a *runtime token* to inject by. An
> abstract class is both a compile-time contract and a runtime token. This one
> subtlety is the difference between "hexagonal in Nest" and "folders named
> hexagonal".

---

## Phase 2 — Domain test (red → green)

### `src/products/domain/entities/product.spec.ts`

Written **before** the entity was implemented. It runs with **zero Nest imports**
— if it can't, the architecture is already broken. This is the testability
payoff of hexagonal architecture, experienced rather than promised:

```ts
import { Product } from './product.js';

it('refuses a sale price below the cost price', () => {
  expect(() => new Product({ id: 'p1', name: 'Coffee', costPrice: 10, salePrice: 5 }))
    .toThrow(/sale price/i);
});

it('refuses a price change below the cost price', () => { /* ... */ });
```

Run: `pnpm test`. Sub-second, no database, no HTTP.

---

## Phase 3 — Application layer (orchestration, no business rules)

One use case per operation. Each is a class with an `execute()` method whose
constructor takes **the port** — never a concrete adapter.

### Step 3.1 — `src/products/application/use-case/create-product.use-case.ts`

Hooks (three of them, watch closely):
1. imports `Product` from **domain/entities** — the application may use the domain
2. imports `ProductRepository` from **domain/repositories** — the port
3. `@Injectable()` — **mandatory**: TypeScript only emits constructor-type
   metadata for decorated classes; without it Nest injects `undefined`
   (this bug passed every unit test and was caught by e2e)

```ts
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Product } from '../../domain/entities/product.js';
import { ProductRepository } from '../../domain/repositories/product.repository.js';

@Injectable()
export class CreateProductUseCase {
  constructor(private readonly products: ProductRepository) {}   // ← depends on the PORT

  async execute(command: CreateProductCommand): Promise<Product> {
    const product = new Product({
      id: randomUUID(),       // identity assigned HERE — the domain never generates ids
      name: command.name,
      costPrice: command.costPrice,
      salePrice: command.salePrice,
    });
    await this.products.save(product);
    return product;
  }
}
```

### Steps 3.2–3.5 — siblings, same shape

| File | Behavior |
|---|---|
| `get-product.use-case.ts` | `findById`, throw `ProductNotFoundError` if `null` |
| `list-products.use-case.ts` | `findAll`, return the array |
| `change-price.use-case.ts` | load → `product.changePrice(newPrice)` (domain enforces) → `save` |
| `delete-product.use-case.ts` | load (404 if missing) → `delete` |

No `updateProduct`: `changePrice` is the **only door** prices pass through, so
the invariant has exactly one place to guard.

### Step 3.6 — `src/products/application/use-case/use-cases.spec.ts`

The framework-independence proof: hand-roll a `FakeProductRepository implements
ProductRepository` (a `Map`), instantiate use cases with `new`, assert behavior.
Nine tests, no Nest, no mocking library.

---

## Phase 4 — Infrastructure (the adapter that satisfies the port)

### `src/products/infrastructure/adapters/secondary/in-memory-product.repository.ts`

*"Secondary" adapter = driven side (your app drives it). Primary adapters
(controller, CLI) drive your app. Databases, queues, caches → secondary.*

Hooks: imports the **port** from domain/repositories and **extends** it. This is
the only file in the feature that knows what "storage" means.

```ts
export class InMemoryProductRepository extends ProductRepository {
  readonly #products = new Map<string, Product>();
  // findById / findAll / save / delete — four trivial methods
}
```

The day Postgres arrives: new file `postgres-product.repository.ts` here, same
four methods, real queries. Nothing in domain/ or application/ changes.

---

## Phase 5 — Presentation (HTTP in, domain language out)

Build in this order: DTOs → response mapper → exception filter → controller.

### Step 5.1 — `src/products/presentation/dto/create-product.dto.ts` — shape only

```ts
export class CreateProductDto {
  @IsString() name: string;
  @IsNumber() costPrice: number;
  @IsNumber() salePrice: number;
}
```

**The layering lesson**: *shape* is presentation's job (missing fields, wrong
types → the `ValidationPipe` rejects before any use case runs); *meaning* is the
domain's job (Price Floor → thrown by the entity). If the domain ever validates
field presence, a layer has collapsed.

### Step 5.2 — `src/products/presentation/product.response.ts` — entity → JSON

```ts
export function toProductResponse(product: Product): ProductResponse {
  return { id: product.id, name: product.name,
           costPrice: product.costPrice, salePrice: product.salePrice };
}
```

Hooks: imports the entity only to *read* it. Exists because `salePrice` is a
prototype getter that `JSON.stringify` would silently drop — and because
entities should never be HTTP responses. The domain stays free to use privacy.

### Step 5.3 — `src/products/presentation/controllers/products-exception.filter.ts` — the translator

```ts
@Catch(ProductNotFoundError, PriceFloorViolationError)
export class ProductsExceptionFilter implements ExceptionFilter {
  catch(exception, host) {
    const status = exception instanceof ProductNotFoundError
      ? HttpStatus.NOT_FOUND            // 404
      : HttpStatus.UNPROCESSABLE_ENTITY; // 422
    response.status(status).json({ statusCode: status, error: exception.name, ... });
  }
}
```

The domain says *"this product does not exist"*; the filter says *404*. The
domain never hears the word "HTTP" — it just throws its own vocabulary.

### Step 5.4 — `src/products/presentation/controllers/products.controller.ts`

Hooks: imports the five use cases (application), the DTOs, the mapper, the filter.
Injects **use cases, never the repository** — the controller cannot bypass the
domain even by accident.

```ts
@Controller('products')
@UseFilters(ProductsExceptionFilter)
export class ProductsController {
  constructor(
    private readonly createProduct: CreateProductUseCase,
    /* ... one use case per operation ... */
  ) {}

  @Post()   async create(@Body() dto: CreateProductDto) {
    return toProductResponse(await this.createProduct.execute(dto));
  }
  @Patch(':id/price') async changePrice(@Param('id') id: string, @Body() dto: ChangePriceDto) { /* same shape */ }
  @HttpCode(HttpStatus.NO_CONTENT) @Delete(':id') async delete(@Param('id') id: string) { /* ... */ }
}
```

Contract: `POST → 201 (422 on Price Floor)` · `GET list → 200` ·
`GET :id → 200/404` · `PATCH :id/price → 200/404/422` · `DELETE :id → 204/404`.

---

## Phase 6 — The wiring (where the two sides finally meet)

### Step 6.1 — `src/products/products.module.ts`

The **only** file that names both the port and the adapter:

```ts
@Module({
  controllers: [ProductsController],
  providers: [
    { provide: ProductRepository, useClass: InMemoryProductRepository },  // ← THE BINDING
    CreateProductUseCase, GetProductUseCase, ListProductsUseCase,
    ChangePriceUseCase, DeleteProductUseCase,
  ],
})
export class ProductsModule {}
```

Swap to Postgres = change this one line to `useClass: PostgresProductRepository`.
Everything else in the repo is untouched. That sentence is the whole point of
hexagonal architecture.

**How the DI resolves it**: `CreateProductUseCase`'s constructor is typed
`products: ProductRepository`. SWC emitted that type as metadata (`decoratorMetadata`).
Nest reads it, looks up the provider registered under the token
`ProductRepository`, finds `InMemoryProductRepository`, and injects it. The
abstract-class port is what makes that lookup possible.

### Step 6.2 — `src/app.module.ts`

```ts
@Module({
  imports: [ProductsModule],
  providers: [{ provide: APP_PIPE, useValue: new ValidationPipe({ transform: true }) }],
})
export class AppModule {}
```

The global `ValidationPipe` via `APP_PIPE` (not `main.ts`) so e2e tests get it too —
**the testing module never runs `main.ts`**.

### Step 6.3 — `src/main.ts` (written first, finished last)

Bootstrap only: `NestFactory.create(AppModule)` + `app.listen(PORT)`. Nothing
else belongs here.

---

## Phase 7 — E2E smoke (proves the adapters connect)

### `test/products.e2e-spec.ts`

Boots the **real** `AppModule` with `Test.createTestingModule`, hits real routes
with Supertest: `POST → 201`, `POST` bad price → `422`, `GET` unknown → `404`.
Run: `pnpm test:e2e`.

---

## Build order recap (why this order works)

| # | Create | Depends on | Why now |
|---|---|---|---|
| 1 | `domain/errors/*` | nothing | the entity will throw them |
| 2 | `domain/entities/product.ts` | errors | the heart: rules live here |
| 3 | `domain/entities/product.spec.ts` | entity | TDD: red before green |
| 4 | `domain/repositories/product.repository.ts` | entity | the port the app will ask for |
| 5 | `application/use-case/*.ts` | domain | orchestration, `@Injectable()` on all |
| 6 | `application/use-case/use-cases.spec.ts` | use cases + port | prove framework-freedom |
| 7 | `infrastructure/adapters/secondary/*` | port | satisfy the contract |
| 8 | `presentation/dto/*`, `product.response.ts` | — | HTTP shapes |
| 9 | `presentation/controllers/*` | use cases | translate HTTP → use case |
| 10 | `products.module.ts` | everything | the single meeting point |
| 11 | `app.module.ts`, `main.ts` | module | bootstrap |
| 12 | `test/*.e2e-spec.ts` | all | prove the wiring |

## New project checklist

1. Scaffold + ESM/SWC/Vitest config (Phase 0)
2. One folder per feature; inside it: `domain/ application/ infrastructure/ presentation/`
3. Domain first: errors → entities → value objects → ports. No `@nestjs/*` imports.
4. Test the domain pure. Red → green.
5. One use case per operation, `@Injectable()`, depending only on ports.
6. Adapter(s) implementing each port; wire `{ provide, useClass }` in the module.
7. Presentation: DTOs (shape), mappers (entity → JSON), filter (domain error → HTTP).
8. Thin e2e against the real module.

**Smell test**: if `domain/` imports `@nestjs/*`, a layer collapsed.
If you can't unit-test a use case without booting Nest, a layer collapsed.
