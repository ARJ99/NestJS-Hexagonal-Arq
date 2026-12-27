# Walkthrough — Build NestJS-Hxg From Scratch

A complete, ordered guide to rebuilding this catalog + orders API with **Hexagonal Architecture**, **DDD**, **NestJS**, and **Prisma + PostgreSQL (Neon)**.

> **The one rule that explains the whole build:** dependencies point **inward**.
> The domain knows nothing about Nest, HTTP, Prisma, or PostgreSQL.
> Use cases know the domain and ports. Controllers, repositories, and databases
> are interchangeable plugs on the outside.

Read [README.md](README.md) for the reference map, [GLOSSARY.md](GLOSSARY.md) for the vocabulary, and [docs/adr/](docs/adr/) for the decisions behind the design.

## How to use this guide

**Every path in this guide starts at the project root** — the `NestJS-Hxg/` folder that contains `package.json`. For example `src/products/domain/entities/product.ts` means `NestJS-Hxg/src/products/domain/entities/product.ts`.

Follow the steps **in order**. Every step has the same shape, so you always know where you are:

| Section in each step | What it tells you |
|---|---|
| **📁 Folders for this step** (always at the top) | The exact folder paths, from the project root, that the step creates or edits — and what goes in each one. |
| **Goal** | What the step achieves and why it comes at this point. |
| **Build in this order** | A numbered list of actions. Create files in this sequence: later files import earlier ones. |
| **File details** | One row per file with its full path and what it does. |
| **Rules** | What each file must enforce, so you can check your work. |
| **Checkpoint** | The command/result that proves the step is complete. **Do not continue until it passes.** |

Do not jump ahead to controllers, Prisma, or Nest modules before the domain and
use cases exist. The order below is the dependency order: each layer only uses
layers already built.

| Step | Build | Main folder(s) | Depends on | Checkpoint |
|---|---|---|---|---|
| 0 | Scaffold + tooling configuration | project root (`NestJS-Hxg/`) | nothing | `pnpm install` works |
| 1 | Shared kernel: `Money`, `Quantity` | `src/shared/domain/` | nothing | `pnpm test` is green |
| 2 | Products domain | `src/products/domain/` | shared kernel | `pnpm test` is green |
| 3 | Products use cases + fake-port tests | `src/products/application/` | products domain | `pnpm test` is green |
| 4 | Orders domain | `src/orders/domain/` | shared kernel | `pnpm test` is green |
| 5 | Orders use cases + fake-port tests | `src/orders/application/` | orders domain, `ProductRepository` port | `pnpm test` is green |
| 6 | Prisma schema, Neon, env validation, PrismaService | `prisma/`, `src/shared/infrastructure/` | ports exist, schema matches domain | `pnpm db:generate` + migrate + seed work |
| 7 | Secondary adapters (in-memory + Prisma) | `*/infrastructure/adapters/secondary/` | ports | `pnpm build` compiles |
| 8 | Primary HTTP adapters | `*/infrastructure/adapters/primary/http/` | use cases, domain errors | controllers compile |
| 9 | Composition roots + boot | `src/products/products.module.ts`, `src/orders/orders.module.ts`, `src/app.module.ts`, `src/main.ts` | everything above | app starts |
| 10 | Integration + e2e tests | `test/` | DB test branch, real `AppModule` | `test:int` + `test:e2e` green |
| 11 | Run manually and smoke test | project root (no new files) | app wired | requests return expected JSON |
| 12 | Document vocabulary and decisions | project root + `docs/` | finished code | glossary + ADRs current |

---

## 1. What you are building

A small API with two feature modules:

- **Products** — a catalog of items with a **SKU**, a **Cost Price**, a **Sale Price**, and the **Price Floor** rule (`salePrice >= costPrice`).
- **Orders** — an aggregate of **Order Lines**, each storing a **Price Snapshot** of the product price when it was added. Total quantity ≥ 10 receives a 5% **Bulk Discount**. Orders move `Draft → Placed → Cancelled`.

Money is handled as **dollar strings with two decimals** (`"12.50"`), exact at every layer: JSON, domain, and `DECIMAL(10,2)` columns.

### Prerequisites

- Node.js 24+
- pnpm
- Neon account + Neon CLI (`npm i -g neon@latest`) or any PostgreSQL connection string
- NestJS CLI is optional (`pnpm dlx @nestjs/cli new ...`)

---

## 2. Final target layout

This is the complete project layout you are building toward. Generated files are marked as generated.

```
NestJS-Hxg/                               ← project root (every path in this guide starts here)
├── package.json, tsconfig.json, …        ← Step 0: tooling files at the root
├── prisma/                               ← Step 6: schema, migrations, seed
├── src/                                  ← all application code (full tree below)
├── test/                                 ← Step 10: support, integration, e2e tests
├── docs/                                 ← Step 12: ADRs and agent docs
├── GLOSSARY.md, README.md, CLAUDE.md     ← Step 12: docs at the root
└── neon.ts, prisma7.config.ts, .env.example  ← Step 6: persistence config at the root
```

The complete `src/` layout:

```
src/
├── main.ts
├── app.module.ts
│
├── generated/prisma/                  ← generated by `pnpm db:generate`; gitignored
│
├── shared/
│   ├── domain/
│   │   ├── errors/
│   │   │   ├── invalid-money.error.ts
│   │   │   └── invalid-quantity.error.ts
│   │   └── value-objects/
│   │       ├── money.ts
│   │       ├── money.spec.ts
│   │       ├── quantity.ts
│   │       └── quantity.spec.ts
│   └── infrastructure/
│       ├── config/env.validation.ts
│       └── prisma/
│           ├── prisma.module.ts
│           └── prisma.service.ts
│
├── products/
│   ├── products.module.ts
│   ├── domain/
│   │   ├── errors/
│   │   │   ├── invalid-product-name.error.ts
│   │   │   ├── invalid-sku.error.ts
│   │   │   ├── price-floor-violation.error.ts
│   │   │   ├── product-not-found.error.ts
│   │   │   └── sku-already-exists.error.ts
│   │   ├── value-objects/
│   │   │   ├── sku.ts
│   │   │   └── sku.spec.ts
│   │   ├── entities/
│   │   │   ├── product.ts
│   │   │   └── product.spec.ts
│   │   └── repositories/
│   │       └── product.repository.ts
│   ├── application/
│   │   └── use-case/
│   │       ├── create-product.use-case.ts
│   │       ├── get-product.use-case.ts
│   │       ├── list-products.use-case.ts
│   │       ├── change-price.use-case.ts
│   │       ├── delete-product.use-case.ts
│   │       └── use-cases.spec.ts
│   └── infrastructure/
│       └── adapters/
│           ├── primary/http/
│           │   ├── dto/
│           │   │   ├── create-product.dto.ts
│           │   │   ├── change-price.dto.ts
│           │   │   └── product.response.ts
│           │   ├── products-exception.filter.ts
│           │   └── products.controller.ts
│           └── secondary/
│               ├── in-memory-product.repository.ts
│               └── prisma/
│                   ├── product.mapper.ts
│                   └── prisma-product.repository.ts
│
└── orders/
    ├── orders.module.ts
    ├── domain/
    │   ├── entities/
    │   │   ├── order.ts
    │   │   ├── order.spec.ts
    │   │   └── order-line.ts
    │   ├── services/
    │   │   ├── discount-policy.ts
    │   │   ├── bulk-discount-policy.ts
    │   │   └── bulk-discount-policy.spec.ts
    │   ├── errors/
    │   │   ├── invalid-customer-name.error.ts
    │   │   ├── invalid-order-state.error.ts
    │   │   ├── order-has-no-lines.error.ts
    │   │   └── order-not-found.error.ts
    │   └── repositories/
    │       └── order.repository.ts
    ├── application/
    │   └── use-case/
    │       ├── create-order.use-case.ts
    │       ├── add-order-line.use-case.ts
    │       ├── remove-order-line.use-case.ts
    │       ├── place-order.use-case.ts
    │       ├── cancel-order.use-case.ts
    │       ├── get-order.use-case.ts
    │       ├── list-orders.use-case.ts
    │       └── use-cases.spec.ts
    └── infrastructure/
        └── adapters/
            ├── primary/http/
            │   ├── dto/
            │   │   ├── create-order.dto.ts
            │   │   ├── add-order-line.dto.ts
            │   │   └── order.response.ts
            │   ├── orders-exception.filter.ts
            │   └── orders.controller.ts
            └── secondary/
                ├── in-memory-order.repository.ts
                └── prisma/
                    ├── order.mapper.ts
                    └── prisma-order.repository.ts
```

**Import rule to check after every step:**

| Layer | May import |
|---|---|
| `domain/*` | other `domain/*` files and `shared/domain/*`. Never `@nestjs/*`, Prisma, HTTP, or infrastructure. |
| `application/*` | `domain/*` and `shared/domain/*`, plus the `@Injectable()` decorator from `@nestjs/common`. Never Prisma, HTTP, or adapters. |
| `infrastructure/adapters/secondary/*` | `domain/*`, `shared/domain/*`, Prisma client, and generated Prisma types. |
| `infrastructure/adapters/primary/http/*` | `application/*` use cases, `domain/*` entities/errors, Nest HTTP/validation APIs. Never Prisma or secondary adapters. |
| `<module>.module.ts` | Ports, adapters, use cases, config, `PrismaModule`. This is the only place a port and its adapter meet. |
| `shared/infrastructure/*` | Nest config and Prisma infrastructure. Never feature domain/use-case code. |

`orders` may import the **`ProductRepository` port** and **`ProductNotFoundError`** from `products/domain/`. That is a domain contract, not infrastructure. `orders` must never import `products/infrastructure/*`.

---

## Step 0 — Scaffold the project and configure tooling

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `NestJS-Hxg/` (the project root — created by the CLI command below) | All tooling/config files: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`, `.swcrc`, `vitest.config.ts`, `vitest.config.int.ts`, `vitest.config.e2e.ts`, `.oxlintrc.json`, `.prettierrc`, `.prettierignore`, `.gitignore`, `.gitattributes`, `pnpm-lock.yaml` |
| `NestJS-Hxg/src/` | Only the scaffold baseline `main.ts` and `app.module.ts` — you replace them in Step 9 |

> This is the only step that works **outside** `src/`. Everything is at the project root (`NestJS-Hxg/`), because these files configure the whole project.

**Goal:** create a NestJS project that uses ESM, fast SWC-based tests with Vitest, linting, formatting, and the script names used throughout this guide.

**Build in this order**

1. **Scaffold the project** with the Nest CLI (first command block below). This creates the `NestJS-Hxg/` folder and its baseline files.
2. **Enter the project root:** `cd NestJS-Hxg`. Every path from now on is relative to this folder.
3. **Install runtime dependencies** with `pnpm add`.
4. **Install dev/test dependencies** with `pnpm add -D`.
5. **Remove the scaffold defaults this project does not use** with `pnpm remove @nestjs/mau ts-loader ts-node source-map-support`, then delete the scaffold's `"deploy": "nest deploy"` script from `package.json` (it belongs to the removed `@nestjs/mau`).
6. **Edit `package.json`** — add `"type": "module"` and the scripts from the scripts table below.
7. **Configure TypeScript and the Nest build**, in order: `tsconfig.json` → `tsconfig.build.json` → `nest-cli.json` → `.swcrc`.
8. **Configure the three test runners:** `vitest.config.ts` → `vitest.config.int.ts` → `vitest.config.e2e.ts`.
9. **Configure linting, formatting, and git hygiene:** `.oxlintrc.json` → `.prettierrc` → `.prettierignore` → `.gitignore` → `.gitattributes`.
10. **Run the checkpoint.** `pnpm install` must succeed.

### Commands

```powershell
pnpm dlx @nestjs/cli new NestJS-Hxg --package-manager pnpm --skip-git
cd NestJS-Hxg

# Runtime dependencies
pnpm add @neon/config @nestjs/config @prisma/adapter-neon @prisma/client class-transformer class-validator dotenv

# Development / test dependencies
pnpm add -D @nestjs/testing @swc/core @types/supertest oxlint oxlint-tsgolint prettier prisma supertest tsx unplugin-swc vitest

# Remove scaffold defaults this project does not use
pnpm remove @nestjs/mau ts-loader ts-node source-map-support
```

The scaffold already provides the core Nest packages (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/cli`, TypeScript, etc.). Use the checked-in `package.json` as the source of truth if a version differs.

> After the `pnpm remove`, also delete `"deploy": "nest deploy"` from `package.json` scripts — it requires `@nestjs/mau`, which was just removed.

### What each dependency is for

**Runtime dependencies — installed in `dependencies`**

| Package | Used by |
|---|---|
| `@nestjs/config` | `ConfigModule` / `ConfigService` in `src/app.module.ts`, `src/main.ts`, both feature modules |
| `@prisma/adapter-neon` | `PrismaNeon` in `prisma.service.ts`, `prisma/seed.ts`, `test/support/test-database.ts` |
| `@prisma/client` | Not imported directly in `src/`, but the generated client in `src/generated/prisma/` imports `@prisma/client/runtime/client` |
| `class-transformer` + `class-validator` | DTO validation via `ValidationPipe` and `env.validation.ts` |
| `dotenv` | Loads env files in `prisma/seed.ts`, `prisma7.config.ts`, `test/support/test-database.ts` |
| `@neon/config` | Only imported by `neon.ts` (Neon config-as-code, evaluated by `neon deploy` in Step 6). Tooling only — the Nest app never imports it at runtime. |

**Dev / test tooling — installed in `devDependencies`**

| Package | Used by |
|---|---|
| `@nestjs/testing` | `test/support/test-app.ts` (boots `AppModule` in e2e tests) |
| `supertest` + `@types/supertest` | HTTP assertions in e2e tests; the `@types` package gives TypeScript types only |
| `vitest` | Test runner for all three tiers |
| `unplugin-swc` + `@swc/core` | Vitest compiles tests with SWC because esbuild cannot emit Nest decorator metadata. `@swc/core` is a peer dependency of `unplugin-swc`, so it must be installed explicitly. |
| `tsx` | Runs `prisma/seed.ts` (`pnpm db:seed`) |
| `prisma` | CLI for `generate`, `migrate`, `seed` |
| `oxlint` + `oxlint-tsgolint` | `pnpm lint`; `--type-aware` requires `oxlint-tsgolint` |
| `prettier` | `pnpm format` |

**Scaffold defaults to remove**

The `pnpm dlx @nestjs/cli new ...` command above writes several packages directly into `package.json` before any `pnpm add` or `pnpm remove` runs. Only the four packages below are not used by this project; the `pnpm remove` command deletes them. Every other package the generator installed stays in `package.json` as installed — no action needed, so those packages are not listed here.

| Package | Why it is removed |
|---|---|
| `@nestjs/mau` | Mau cloud deploy CLI, used only by the scaffold's `deploy` script. Not needed unless deploying to Mau. |
| `ts-loader` | Only needed for webpack builds (`nest build --webpack`); `pnpm build` uses `tsc`. |
| `ts-node` | Not called by any script; the seed runs with `tsx` and the build uses `tsc`. |
| `source-map-support` | Not imported anywhere in this project. |

### File details — all at the project root (`NestJS-Hxg/`)

| Path | Purpose |
|---|---|
| `package.json` | Project metadata, dependencies, and scripts. Must contain `"type": "module"` so the project runs as ESM. |
| `tsconfig.json` | TypeScript config: `module`/`moduleResolution` set to `nodenext`, target `ES2023`, `strict: true`, decorator metadata enabled, `types: ["vitest/globals", "node"]`, output to `dist`. |
| `tsconfig.build.json` | Build-only config extending `tsconfig.json`: `rootDir: "./src"`, includes `src`, excludes `test`, `dist`, and `**/*spec.ts`. |
| `nest-cli.json` | Nest CLI config: `sourceRoot: "src"`, deletes `outDir` before each build. |
| `.swcrc` | SWC config with TypeScript syntax, `legacyDecorator`, and `decoratorMetadata`. Nest DI needs decorator metadata; SWC emits it. |
| `vitest.config.ts` | Unit-test config: includes `src/**/*.spec.ts`, enables globals, uses `unplugin-swc` with ES modules (because esbuild cannot emit Nest decorator metadata). |
| `vitest.config.int.ts` | Integration-test config: includes `test/integration/**/*.int-spec.ts`, sets `fileParallelism: false` because DB tests share one test branch and truncate tables. |
| `vitest.config.e2e.ts` | End-to-end config: includes `test/**/*.e2e-spec.ts`, also `fileParallelism: false` for the same reason. |
| `.oxlintrc.json` | Linter config: ignores `src/generated/**` and `dist/**`, enables type-aware linting, makes `typescript/no-floating-promises` an error. |
| `.prettierrc` | Formatting rules: `singleQuote: true`, `trailingComma: "all"`. |
| `.prettierignore` | Files Prettier must not touch: `node_modules`, `dist`, `coverage`, `src/generated`, `prisma/migrations`, `pnpm-lock.yaml`. |
| `.gitignore` | Ignores build output, `node_modules`, generated Prisma client `src/generated`, Neon local context `.neon`, and local env files (`.env`, `.env.local`, `.env.test.local`, etc.). |
| `.gitattributes` | Normalizes text files to LF line endings: `* text=auto eol=lf`. |
| `pnpm-lock.yaml` | Lockfile generated by pnpm. Commit it; do not edit it by hand. |

> `.env.example`, `neon.ts`, and `prisma7.config.ts` are created/configured in Step 6 because they belong to persistence.

### package.json scripts

| Script | Command / purpose |
|---|---|
| `pnpm test` | `vitest run` — unit tests under `src/**/*.spec.ts`; no Nest app and no DB. |
| `pnpm test:watch` | `vitest` in watch mode. |
| `pnpm test:cov` | Unit tests with coverage. |
| `pnpm test:int` | Integration tests with `vitest.config.int.ts`. |
| `pnpm test:e2e` | End-to-end tests with `vitest.config.e2e.ts`. |
| `pnpm build` | `nest build`. |
| `pnpm start:dev` | `nest start --watch`. |
| `pnpm lint` | `oxlint --type-aware src/ test/`. |
| `pnpm format` | Prettier over `src/**/*.ts` and `test/**/*.ts`. |
| `pnpm db:generate` | Regenerate Prisma Client into `src/generated/prisma`. |
| `pnpm db:migrate` | `prisma migrate dev` — create/apply a development migration. |
| `pnpm db:deploy` | `prisma migrate deploy` — apply committed migrations. |
| `pnpm db:deploy:test` | Apply migrations to the test branch using `.env.test.local`. |
| `pnpm db:seed` | `tsx prisma/seed.ts` — insert sample products. |

### ESM convention used everywhere

Because `package.json` has `"type": "module"`, every **relative** TypeScript import must end with `.js`, even though the source file is `.ts`:

```ts
import { Money } from '../../../shared/domain/value-objects/money.js';
import { Product } from './product.js';
```

### Checkpoint

- `pnpm install` succeeds.
- Relative imports in any `.ts` file end in `.js`.
- `src/main.ts` and `src/app.module.ts` exist as the scaffold baseline; they are replaced in Step 9.

---

## Step 1 — Build the shared kernel

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `src/shared/domain/errors/` | `invalid-money.error.ts`, `invalid-quantity.error.ts` — **create these first** |
| `src/shared/domain/value-objects/` | `money.ts`, `quantity.ts`, and their tests `money.spec.ts`, `quantity.spec.ts` (tests live next to the code they test) |

**Goal:** create the tiny, dependency-free building blocks both modules need: exact money arithmetic and a bounded quantity.

**Why a shared kernel?** Both Products and Orders price and count things. Keep it minimal: if only one module uses a concept, put it in that module's domain instead.

**Build in this order**

1. **Create the errors** in `src/shared/domain/errors/`:
   - `invalid-money.error.ts`
   - `invalid-quantity.error.ts`
   (Why first: the value objects import and throw them.)
2. **Create `Money`** — `src/shared/domain/value-objects/money.ts` (imports `InvalidMoneyError`).
3. **Create `Quantity`** — `src/shared/domain/value-objects/quantity.ts` (imports `InvalidQuantityError`).
4. **Write the unit tests** beside the code: `money.spec.ts`, then `quantity.spec.ts`.
5. **Run the checkpoint:** `pnpm test`.

### File details

| Path | Purpose |
|---|---|
| `src/shared/domain/errors/invalid-money.error.ts` | Error thrown whenever a value cannot be a valid `Money`: malformed dollar string, negative subtraction result, bad multiplier, or bad percentage. Sets `name = 'InvalidMoneyError'`. |
| `src/shared/domain/errors/invalid-quantity.error.ts` | Error thrown when a quantity is not a whole number from 1 to 999. Sets `name = 'InvalidQuantityError'`. |
| `src/shared/domain/value-objects/money.ts` | Immutable, non-negative USD value object created from and rendered as dollar strings. Stores an integer count of cents (`#hundredths`) privately so arithmetic is exact. |
| `src/shared/domain/value-objects/quantity.ts` | Immutable whole-number value object representing units of a product, bounded to `1..999`. |
| `src/shared/domain/value-objects/money.spec.ts` | Pure unit tests for parsing, formatting, arithmetic, rounding, comparisons, and invalid inputs. |
| `src/shared/domain/value-objects/quantity.spec.ts` | Pure unit tests for bounds, addition, invalid values, and equality. |

### Rules every file must enforce

**`Money`**

- Created with `Money.fromDollars(value)`.
- Valid inputs: `"12"`, `"12.5"`, `"12.50"` (pattern `^\d+(\.\d{1,2})?$`).
- Invalid inputs: `"-1"`, `"12.345"`, `"$12.50"`, `"12."`, numbers, non-strings → throw `InvalidMoneyError`.
- `toDollars()` always returns exactly two decimals: `"12.50"`.
- `zero()` returns `"0.00"`.
- `add(other)` and `subtract(other)` are exact. Subtraction below zero throws `InvalidMoneyError`.
- `multiplyBy(quantity)` only accepts a non-negative safe integer; bad values throw `InvalidMoneyError`.
- `percent(percent)` accepts an integer `0..100`, rounded **half-up to the cent**, using integer arithmetic: `Math.floor((hundredths * percent + 50) / 100)`.
- `equals(other)` and `lessThan(other)` compare exact amounts.
- Never expose an internal cents number or drift through floating-point dollars.

**`Quantity`**

- Accepts only integers `1..999`; otherwise throws `InvalidQuantityError`.
- Exposes `value` via a getter.
- `add(other)` constructs a new `Quantity`, so a sum above 999 automatically throws.
- `equals(other)` compares by value.

Example behavior:

```ts
const price = Money.fromDollars('12.50');
price.multiplyBy(10).toDollars(); // "125.00"
price.percent(5).toDollars();     // "0.63" (5% of 12.50 = 0.625 → half-up)
```

### Architecture rules

- No `@nestjs/*`, Prisma, HTTP, or Node framework imports in `shared/domain/`.
- Errors are plain `Error` subclasses. HTTP status mapping happens later in exception filters, never in the domain.

### Checkpoint

```powershell
pnpm test
```

`money.spec.ts` and `quantity.spec.ts` pass in milliseconds without Nest or a database.

---

## Step 2 — Build the Products domain (the inside)

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `src/products/domain/errors/` | 5 error files — **create these first** |
| `src/products/domain/value-objects/` | `sku.ts`, then `sku.spec.ts` |
| `src/products/domain/entities/` | `product.ts`, then `product.spec.ts` |
| `src/products/domain/repositories/` | `product.repository.ts` — the repository port (abstract class) |

**Goal:** model a Product, its SKU, its Price Floor invariant, its domain errors, and the repository port.

**Build in this order**

1. **Create the 5 errors** in `src/products/domain/errors/` (listed in the details table below). They depend on nothing.
2. **Create the SKU value object** — `src/products/domain/value-objects/sku.ts` (imports `InvalidSkuError`).
3. **Create the Product entity** — `src/products/domain/entities/product.ts` (imports `Sku`, `Money`, `InvalidProductNameError`, `PriceFloorViolationError`).
4. **Create the repository port** — `src/products/domain/repositories/product.repository.ts` (imports `Product` and `Sku`; it is the contract the adapters in Step 7 will implement).
5. **Write the unit tests** beside the code: `sku.spec.ts`, `product.spec.ts`.
6. **Run the checkpoint:** `pnpm test`.

### File details

#### Files: errors

| Path | Purpose |
|---|---|
| `src/products/domain/errors/invalid-sku.error.ts` | Thrown by `Sku` when the normalized value does not match `^[A-Z0-9-]{3,20}$`. |
| `src/products/domain/errors/invalid-product-name.error.ts` | Thrown by `Product` when the trimmed name is empty. |
| `src/products/domain/errors/price-floor-violation.error.ts` | Thrown by `Product`'s constructor or `changePrice()` when the Sale Price is below the Cost Price. |
| `src/products/domain/errors/product-not-found.error.ts` | Thrown by product use cases when a lookup by id returns `null`. Part of the domain language even though the use case raises it. |
| `src/products/domain/errors/sku-already-exists.error.ts` | Thrown by `CreateProductUseCase` when another product already owns the SKU. |

Every error sets a stable `name` (for example `PriceFloorViolationError`); HTTP exception filters later map those names/types to statuses.

#### Files: value object, entity, port, tests

| Path | Purpose |
|---|---|
| `src/products/domain/value-objects/sku.ts` | SKU value object: trims input, uppercases it, validates `^[A-Z0-9-]{3,20}$`, throws `InvalidSkuError` on failure, exposes `value` and `equals(other)`. So `"cof-001"` and `" COF-001 "` are the same SKU. |
| `src/products/domain/value-objects/sku.spec.ts` | Tests normalization, valid lengths, rejected characters/empty values, and equality. |
| `src/products/domain/entities/product.ts` | Product entity with `id`, `sku: Sku`, trimmed non-empty `name`, `costPrice: Money`, and private `#salePrice: Money`. |
| `src/products/domain/entities/product.spec.ts` | Tests Price Floor on construction, equal prices allowed, `changePrice()` rules, name trimming/emptiness, and SKU retention. |
| `src/products/domain/repositories/product.repository.ts` | The driven port: abstract `ProductRepository` with `findById`, `findBySku`, `findAll`, `save`, `delete`. |

### Rules every file must enforce

**`Product`**

- Constructor and `changePrice(newSalePrice)` both call the Price Floor check: `salePrice < costPrice` → throw `PriceFloorViolationError`.
- `salePrice` has a public getter but no setter; the only way to change it is `changePrice()`.
- `name` is trimmed in the constructor and must be non-empty → otherwise `InvalidProductNameError`.
- `sku` is already a validated `Sku`; `costPrice` is already a validated `Money`.
- The entity never generates its own id. The use case assigns `randomUUID()`.

**`ProductRepository` port**

Use an `abstract class`, not a TypeScript `interface`:

```ts
export abstract class ProductRepository {
  abstract findById(id: string): Promise<Product | null>;
  abstract findBySku(sku: Sku): Promise<Product | null>;
  abstract findAll(): Promise<Product[]>;
  abstract save(product: Product): Promise<void>;
  abstract delete(id: string): Promise<void>;
}
```

An abstract class is both a compile-time contract and a runtime token for Nest DI. Interfaces are erased at compile time and cannot be injected.

### Architecture rules

- No `@nestjs/*` or Prisma imports anywhere under `src/products/domain/`.
- The entity does not know how it is stored or transported.

### Checkpoint

```powershell
pnpm test
```

`sku.spec.ts` and `product.spec.ts` pass, alongside the shared-kernel tests.

---

## Step 3 — Build the Products use cases

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `src/products/application/use-case/` | All 5 use case classes plus `use-cases.spec.ts` with a `FakeProductRepository` |

**Goal:** add one class per product operation. Each use case orchestrates domain objects and ports; no business rules live here if the domain can hold them.

**Build in this order**

1. `src/products/application/use-case/create-product.use-case.ts`
2. `src/products/application/use-case/get-product.use-case.ts`
3. `src/products/application/use-case/list-products.use-case.ts`
4. `src/products/application/use-case/change-price.use-case.ts`
5. `src/products/application/use-case/delete-product.use-case.ts`
6. `src/products/application/use-case/use-cases.spec.ts` — writes a hand-written `FakeProductRepository` (a `Map`) that implements the port, then tests all five use cases.
7. **Run the checkpoint:** `pnpm test`.

> Order matters for understanding: `CreateProductUseCase` shows port + domain together; the others follow the same "load → call domain → save" pattern. All five only import the `ProductRepository` port, domain classes/errors, and `randomUUID`.

### File details

| Path | Purpose |
|---|---|
| `src/products/application/use-case/create-product.use-case.ts` | `CreateProductUseCase`: takes `CreateProductCommand { name, sku, costPrice, salePrice }` (all plain strings), builds `new Sku`, checks `findBySku`, throws `SkuAlreadyExistsError` if duplicate, creates `Product` with `randomUUID()`, converts prices with `Money.fromDollars`, saves and returns it. |
| `src/products/application/use-case/get-product.use-case.ts` | `GetProductUseCase`: loads by id; throws `ProductNotFoundError` if missing. |
| `src/products/application/use-case/list-products.use-case.ts` | `ListProductsUseCase`: returns `products.findAll()`. |
| `src/products/application/use-case/change-price.use-case.ts` | `ChangePriceUseCase`: takes `ChangePriceCommand { productId, newPrice }`, loads the product or throws `ProductNotFoundError`, calls `product.changePrice(Money.fromDollars(newPrice))`, saves and returns it. The Price Floor is enforced by the entity. |
| `src/products/application/use-case/delete-product.use-case.ts` | `DeleteProductUseCase`: loads the product first (throws `ProductNotFoundError` if missing), then calls `products.delete(id)`. |
| `src/products/application/use-case/use-cases.spec.ts` | Tests all five use cases against a hand-written `FakeProductRepository` backed by a `Map`. Covers id assignment, SKU/price normalization, duplicate SKU, malformed SKU, Price Floor bubbling up, missing products, price changes, listing, and deletion. |

### Rules every use case must follow

- Decorate the class with `@Injectable()`. That decorator is the **only** Nest import allowed in `application/`.
- Depend only on `ProductRepository` (the port), never on Prisma, controllers, or HTTP.
- Commands are plain data interfaces with primitives (strings/numbers). Use cases never import HTTP DTO classes; the controller passes DTO-shaped data by structural typing.
- Identity (`randomUUID()`) is assigned in the use case, not in the domain entity.
- If a use case is hard to unit-test without Nest or a database, a layer collapsed. Here the `Map`-backed fake implements the port directly.

### Checkpoint

```powershell
pnpm test
```

`use-cases.spec.ts` passes with no Nest testing module and no database.

---

## Step 4 — Build the Orders domain

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `src/orders/domain/errors/` | 4 error files — **create these first** |
| `src/orders/domain/services/` | `discount-policy.ts` (contract), `bulk-discount-policy.ts`, `bulk-discount-policy.spec.ts` |
| `src/orders/domain/entities/` | `order-line.ts`, `order.ts`, `order.spec.ts` |
| `src/orders/domain/repositories/` | `order.repository.ts` — the repository port |

**Goal:** model the Order aggregate, its Order Lines with Price Snapshots, the Bulk Discount domain service, order errors, and the Order repository port.

**Build in this order**

1. **Create the 4 errors** in `src/orders/domain/errors/` (listed in the details table below).
2. **Create the discount contract** — `src/orders/domain/services/discount-policy.ts`. It is a tiny interface `DiscountPolicy` that `order.ts` imports as a type, so it must exist before `order.ts`.
3. **Create `OrderLine`** — `src/orders/domain/entities/order-line.ts` (imports `Money`, `Quantity`).
4. **Create the Bulk Discount service** — `src/orders/domain/services/bulk-discount-policy.ts` (implements `DiscountPolicy`, uses `OrderLine` and `Money`).
5. **Create the Order aggregate root** — `src/orders/domain/entities/order.ts` (imports `OrderLine`, the errors, `DiscountPolicy` type, `Money`, `Quantity`).
6. **Create the repository port** — `src/orders/domain/repositories/order.repository.ts` (imports `Order`).
7. **Write the unit tests** beside the code: `src/orders/domain/services/bulk-discount-policy.spec.ts`, then `src/orders/domain/entities/order.spec.ts`.
8. **Run the checkpoint:** `pnpm test`.

### File details

#### Files: errors

| Path | Purpose |
|---|---|
| `src/orders/domain/errors/invalid-customer-name.error.ts` | Thrown by `Order` when the trimmed customer name is empty. |
| `src/orders/domain/errors/invalid-order-state.error.ts` | Thrown when an action (add line, remove line, place, cancel) is illegal for the current `OrderStatus`. |
| `src/orders/domain/errors/order-has-no-lines.error.ts` | Thrown by `Order.place()` when a Draft order has zero lines. |
| `src/orders/domain/errors/order-not-found.error.ts` | Thrown by order use cases when `OrderRepository.findById()` returns `null`. |

#### Files: entities

| Path | Purpose |
|---|---|
| `src/orders/domain/entities/order-line.ts` | Entity inside the Order aggregate: `productId`, `productName`, `unitPrice: Money` (the **Price Snapshot**), and `quantity: Quantity`. Exposes `lineAmount()` and `withQuantity()`. |
| `src/orders/domain/entities/order.ts` | The aggregate root. Holds `id`, trimmed non-empty `customerName`, private `#status`, and private `#lines: Map<string, OrderLine>`. Contains all state-transition and line-mutation methods plus derived totals. |
| `src/orders/domain/entities/order.spec.ts` | Pure tests for the aggregate: initial state, name validation, adding lines with snapshots, merging repeated products while keeping the original snapshot, quantity cap on merge, removing lines, illegal transitions, duplicate-line rebuild guard, and totals with/without Bulk Discount. |

#### Files: domain services

| Path | Purpose |
|---|---|
| `src/orders/domain/services/discount-policy.ts` | Interface `DiscountPolicy` with `discountFor(lines: readonly OrderLine[]): Money`. A domain service contract for rules that span several lines. |
| `src/orders/domain/services/bulk-discount-policy.ts` | `BulkDiscountPolicy` implements `DiscountPolicy`: if total quantity across all lines is ≥ 10, return `subtotal.percent(5)`; otherwise return `Money.zero()`. Constants: `MIN_TOTAL_QUANTITY = 10`, `DISCOUNT_PERCENT = 5`. |
| `src/orders/domain/services/bulk-discount-policy.spec.ts` | Tests no lines, below threshold, at threshold, and half-up cent rounding. |

#### Files: repository port

| Path | Purpose |
|---|---|
| `src/orders/domain/repositories/order.repository.ts` | The driven port: abstract `OrderRepository` with `findById(id)`, `findAll()`, and `save(order)`. Saving an order saves the whole aggregate: its fields and all Order Lines together. |

### Rules every file must enforce

**`OrderLine`**

- Fields are readonly; the line is immutable.
- `lineAmount()` returns `unitPrice.multiplyBy(quantity.value)`.
- `withQuantity(newQuantity)` returns a **new** `OrderLine` keeping the original `productName` and `unitPrice` Price Snapshot.

**`Order` (aggregate root)**

- `OrderStatus` is a `const` object + union type with values `'Draft'`, `'Placed'`, `'Cancelled'`. This keeps the same string values as the Prisma enum without depending on a TypeScript enum.
- Exposes `ProductSnapshot { productId, productName, unitPrice }` and `OrderTotals { subtotal, discount, total }`.
- Constructor validates the customer name is trimmed and non-empty → otherwise `InvalidCustomerNameError`.
- Constructor rebuilds `#lines` from props and rejects duplicate productIds with an error.
- `addLine(snapshot, quantity)`:
  - only allowed in `Draft` → otherwise `InvalidOrderStateError`;
  - same product already on the order → increase quantity with `existing.quantity.add(quantity)` and **keep the original Price Snapshot**;
  - new product → add a new `OrderLine`.
- `removeLine(productId)`: only allowed in `Draft`; removing a product that is not on the order is a no-op.
- `place()`: only from `Draft`; requires at least one line → otherwise `OrderHasNoLinesError`; moves to `Placed`.
- `cancel()`: allowed from `Draft` or `Placed`; cancelling an already `Cancelled` order throws `InvalidOrderStateError`.
- `totals(policy)` derives:
  - `subtotal` = sum of all `lineAmount()`;
  - `discount` = `policy.discountFor(lines)`;
  - `total` = `subtotal.subtract(discount)`.
  Totals are **never stored**; they are always derived.
- `#assertDraft(action)` centralizes the "only Draft can be edited" rule.
- `lines` getter returns a read-only copy; callers cannot mutate the internal `Map`.

### Why passing a `ProductSnapshot` into `addLine` matters

The Order domain must not call the Products repository or import Products infrastructure. The **use case** fetches the product through the `ProductRepository` port and passes a snapshot `{ productId, productName, unitPrice: product.salePrice }` into `order.addLine(...)`. This keeps the aggregate pure and makes Price Snapshots explicit.

### Architecture rules

- No `@nestjs/*` or Prisma imports anywhere under `src/orders/domain/`.
- The Bulk Discount lives in a domain service because it needs all lines, not one line.
- The entity never imports another module's repository or infrastructure.

### Checkpoint

```powershell
pnpm test
```

`order.spec.ts` and `bulk-discount-policy.spec.ts` pass, alongside all previous tests.

---

## Step 5 — Build the Orders use cases

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `src/orders/application/use-case/` | All 7 order use case classes plus `use-cases.spec.ts` with `FakeOrderRepository` and `FakeProductRepository` |

**Goal:** add one class per order operation. Each loads or creates the aggregate, calls its domain method, and saves it.

**Build in this order**

1. `src/orders/application/use-case/create-order.use-case.ts`
2. `src/orders/application/use-case/add-order-line.use-case.ts` (the only use case that depends on another module's port: `ProductRepository`)
3. `src/orders/application/use-case/remove-order-line.use-case.ts`
4. `src/orders/application/use-case/place-order.use-case.ts`
5. `src/orders/application/use-case/cancel-order.use-case.ts`
6. `src/orders/application/use-case/get-order.use-case.ts`
7. `src/orders/application/use-case/list-orders.use-case.ts`
8. `src/orders/application/use-case/use-cases.spec.ts` — Map-backed fakes for both ports, then tests all seven use cases.
9. **Run the checkpoint:** `pnpm test`.

### File details

| Path | Purpose |
|---|---|
| `src/orders/application/use-case/create-order.use-case.ts` | `CreateOrderUseCase`: takes `CreateOrderCommand { customerName }`, constructs a new Draft `Order` with `randomUUID()` and empty lines, saves and returns it. |
| `src/orders/application/use-case/add-order-line.use-case.ts` | `AddOrderLineUseCase`: takes `AddOrderLineCommand { orderId, productId, quantity }`. Builds `new Quantity(quantity)`, loads the order (`OrderNotFoundError`), loads the product through `ProductRepository` (`ProductNotFoundError`), snapshots product id/name/current `salePrice`, calls `order.addLine(...)`, saves and returns the order. |
| `src/orders/application/use-case/remove-order-line.use-case.ts` | `RemoveOrderLineUseCase`: takes `{ orderId, productId }`, loads the order, calls `order.removeLine(productId)`, saves and returns it. |
| `src/orders/application/use-case/place-order.use-case.ts` | `PlaceOrderUseCase`: loads the order, calls `order.place()`, saves and returns it. |
| `src/orders/application/use-case/cancel-order.use-case.ts` | `CancelOrderUseCase`: loads the order, calls `order.cancel()`, saves and returns it. |
| `src/orders/application/use-case/get-order.use-case.ts` | `GetOrderUseCase`: loads by id; throws `OrderNotFoundError` if missing. |
| `src/orders/application/use-case/list-orders.use-case.ts` | `ListOrdersUseCase`: returns `orders.findAll()`. |
| `src/orders/application/use-case/use-cases.spec.ts` | Tests all seven use cases against `FakeOrderRepository` and `FakeProductRepository` Map fakes. Covers snapshot capture, merge keeping original price after catalog price changes, unknown order/product, invalid quantities, non-Draft edits, line removal, place/cancel transitions, and list/get. |

### Cross-module orchestration in `AddOrderLineUseCase`

This use case shows the only allowed cross-module dependency:

```ts
const order = await this.orders.findById(command.orderId);
if (!order) throw new OrderNotFoundError(command.orderId);

const product = await this.products.findById(command.productId);
if (!product) throw new ProductNotFoundError(command.productId);

order.addLine(
  { productId: product.id, productName: product.name, unitPrice: product.salePrice },
  quantity,
);
await this.orders.save(order);
return order;
```

It depends on the **`ProductRepository` port** exported from `products/domain/`, not on the products module's infrastructure.

### Rules every use case must follow

- Decorate with `@Injectable()`.
- Depend only on ports (`OrderRepository`, and `ProductRepository` where needed).
- Load → call a domain method → save. The domain decides whether the operation is legal.
- No HTTP, DTO, Prisma, or adapter imports in `application/`.

### Checkpoint

```powershell
pnpm test
```

Both `use-cases.spec.ts` files and all domain tests pass. At this point the entire business model is tested with zero framework bootstrapping and zero database.

---

## Step 6 — Persistence foundation: Prisma schema, Neon, env validation, PrismaService

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `prisma/` | `schema.prisma` first, then `seed.ts`; `prisma/migrations/` is generated by `pnpm db:migrate` (commit it, never hand-edit it) |
| project root (`NestJS-Hxg/`) | `.env.example`, `prisma7.config.ts`, `neon.ts` (created by `neon init`), plus local-only `.env.local` and `.env.test.local` (gitignored — never commit) |
| `src/shared/infrastructure/config/` | `env.validation.ts` |
| `src/shared/infrastructure/prisma/` | `prisma.service.ts`, then `prisma.module.ts` |
| `src/generated/prisma/` | Generated by `pnpm db:generate` — gitignored, never edited by hand |

**Goal:** define the database shape that matches the domain, configure Neon branches and environment validation, and create the shared Prisma service.

This is the only persistence-related step that is not an adapter. It prepares the generated Prisma Client, the database tables, the seed script, and the shared infrastructure that the secondary adapters will use.

**Build in this order**

1. **Write the Prisma schema** — `prisma/schema.prisma` (full file below).
2. **Document the environment** — `.env.example` at the project root.
3. **Configure Prisma 7** — `prisma7.config.ts` at the project root.
4. **Set up Neon** (commands below): `neon init` creates `neon.ts` and pulls `.env.local`; `neon deploy` applies the branch policy; create the `test` branch; pull `.env.test.local`.
5. **Generate the Prisma Client** — `pnpm db:generate` creates `src/generated/prisma/`.
6. **Create and apply the initial migration** — `pnpm db:migrate` (name it `init`). This generates `prisma/migrations/20261224000000_init/migration.sql` and `prisma/migrations/migration_lock.toml`. In deployed environments use `pnpm db:deploy` instead; apply it to the test branch with `pnpm db:deploy:test`.
7. **Write the seed script** — `prisma/seed.ts`, then run `pnpm db:seed`.
8. **Add typed environment validation** — `src/shared/infrastructure/config/env.validation.ts`.
9. **Create the shared Prisma service** — `src/shared/infrastructure/prisma/prisma.service.ts`, then `src/shared/infrastructure/prisma/prisma.module.ts` (the module provides and exports the service).
10. **Run the checkpoint** (listed at the end of this step).

### File details

| Path | Purpose |
|---|---|
| `prisma/schema.prisma` | Prisma schema and generator config. Defines `OrderStatus`, `Product`, `Order`, and `OrderLine` models and maps them to tables. |
| `prisma/migrations/20261224000000_init/migration.sql` | The generated initial SQL migration: creates the `OrderStatus` enum, `products`, `orders`, `order_lines`, the unique SKU index, and the FK with `ON DELETE CASCADE`. Commit it. Do not hand-write generated migrations. |
| `prisma/migrations/migration_lock.toml` | Prisma Migrate lock file (`provider = "postgresql"`). Generated; commit it. |
| `prisma7.config.ts` | Prisma 7 config: loads `.env.local` then `.env`; points to `prisma/schema.prisma` and `prisma/migrations`; registers `tsx prisma/seed.ts` as seed command; uses `DATABASE_URL_UNPOOLED` for migrations with fallback to `DATABASE_URL`. |
| `prisma/seed.ts` | Seed script: loads env, creates a Neon Adapter-backed Prisma Client, upserts three sample products (`COF-001`, `TEA-001`, `MUG-001`) by SKU with dollar strings, then disconnects. |
| `.env.example` | Template documenting `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `PERSISTENCE_DRIVER`, `PORT`, and `TEST_DATABASE_URL`. Copy values into `.env.local` or let Neon write them. |
| `neon.ts` | Neon branch policy created by `neon init`; commit it. Default branch uses project defaults; new non-default branches auto-expire with `ttl: "7d"`. |
| `src/shared/infrastructure/config/env.validation.ts` | Typed environment validation used by `ConfigModule`: `PORT` integer `1..65535` default `3000`; `PERSISTENCE_DRIVER` in `['prisma', 'memory']` default `'prisma'`; optional `DATABASE_URL`. Runs `class-validator`'s `validateSync`; throws a clear error on invalid config; requires `DATABASE_URL` unless driver is `memory`. Fails fast at boot. |
| `src/shared/infrastructure/prisma/prisma.service.ts` | Owns the single Prisma Client. Lazily builds it on first `client` access with `PrismaNeon({ connectionString: DATABASE_URL })`; throws if `DATABASE_URL` is missing. Implements `OnModuleDestroy` to `$disconnect()`. Lazy construction lets the app boot in `memory` mode without a DB. |
| `src/shared/infrastructure/prisma/prisma.module.ts` | Nest module that provides and exports `PrismaService`, so both feature modules share one Prisma connection. |

### Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider               = "prisma-client"
  output                 = "../src/generated/prisma"
  runtime                = "nodejs"
  moduleFormat           = "esm"
  generatedFileExtension = "ts"
  importFileExtension    = "js"
}

datasource db {
  provider = "postgresql"
}

enum OrderStatus {
  Draft
  Placed
  Cancelled
}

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

  @@id([orderId, productId])
  @@map("order_lines")
}
```

Important persistence choices:

- Money columns are `DECIMAL(10,2)`, never floating-point columns.
- `products.sku` has a unique index, so the database also enforces SKU uniqueness.
- `order_lines` has composite primary key `(orderId, productId)`, enforcing at most one line per product per order.
- Deleting an order cascades to its lines.
- Totals (`subtotal`, `discount`, `total`) are not columns; they are derived by `Order.totals()`.
- The generator outputs ESM TypeScript into `src/generated/prisma/`, which is gitignored and regenerated with `pnpm db:generate`.

### Environment variables

| Variable | Used by | Meaning |
|---|---|---|
| `DATABASE_URL` | app runtime, PrismaService, seed | Pooled Neon connection string. |
| `DATABASE_URL_UNPOOLED` | Prisma Migrate / `prisma7.config.ts` | Direct connection for schema changes. |
| `TEST_DATABASE_URL` | integration + e2e tests | Connection string of the Neon test branch. |
| `PERSISTENCE_DRIVER` | module factories | `prisma` (default) or `memory`. |
| `PORT` | `main.ts` | HTTP port, default `3000`. |

Never commit `.env`, `.env.local`, or `.env.test.local`.

### Neon setup

Requires the Neon CLI and account.

```powershell
neon init -y --org-id <your-org-id> --project-id <your-project-id> --branch production --services postgres
neon deploy
neon branches create --name test
neon env pull --branch test --file .env.test.local --env DATABASE_URL --env DATABASE_URL_UNPOOLED
```

- `neon init` links the project, adds Neon packages, creates `neon.ts`, and pulls the production branch connection strings into `.env.local`.
- `neon deploy` applies `neon.ts` branch policy.
- The test branch is separate because tests truncate tables. `.env.test.local` is gitignored.

### Generate, migrate, seed

```powershell
pnpm db:generate    # generate src/generated/prisma from schema.prisma
pnpm db:migrate     # development: create + apply a migration (e.g. init)
pnpm db:deploy      # apply committed migrations to the configured database
pnpm db:deploy:test # apply migrations to the test branch via .env.test.local
pnpm db:seed        # upsert the three sample products
```

If creating the initial migration from scratch, use Prisma Migrate in development (`pnpm db:migrate`, naming it `init`). The committed reference migration is `prisma/migrations/20261224000000_init/migration.sql`.

### Checkpoint

- `pnpm db:generate` creates `src/generated/prisma/`.
- `pnpm db:deploy` (or `pnpm db:migrate` in development) creates the tables.
- `pnpm db:seed` inserts three products.
- Starting the app with an invalid `PERSISTENCE_DRIVER` fails fast at boot.

---

## Step 7 — Build the secondary adapters (driven side)

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `src/products/infrastructure/adapters/secondary/` | `in-memory-product.repository.ts` |
| `src/products/infrastructure/adapters/secondary/prisma/` | `product.mapper.ts`, then `prisma-product.repository.ts` |
| `src/orders/infrastructure/adapters/secondary/` | `in-memory-order.repository.ts` |
| `src/orders/infrastructure/adapters/secondary/prisma/` | `order.mapper.ts`, then `prisma-order.repository.ts` |

**Goal:** implement both repository ports twice: once with Prisma + mappers, once with in-memory `Map`s. This proves the domain and use cases never depend on a database.

Create the adapters after the ports (Steps 2 and 4) and Prisma Client (Step 6) exist. No domain or use-case file changes in this step.

**Build in this order**

1. **Products in-memory adapter** — `src/products/infrastructure/adapters/secondary/in-memory-product.repository.ts` (implements `ProductRepository` from `src/products/domain/repositories/`).
2. **Products mapper** — `src/products/infrastructure/adapters/secondary/prisma/product.mapper.ts` (row ↔ domain; uses `Money`, `Sku`).
3. **Products Prisma adapter** — `src/products/infrastructure/adapters/secondary/prisma/prisma-product.repository.ts` (uses the mapper and the generated `PrismaClient`).
4. **Orders in-memory adapter** — `src/orders/infrastructure/adapters/secondary/in-memory-order.repository.ts` (implements `OrderRepository`).
5. **Orders mapper** — `src/orders/infrastructure/adapters/secondary/prisma/order.mapper.ts` (rows ↔ `Order` + `OrderLine` aggregates).
6. **Orders Prisma adapter** — `src/orders/infrastructure/adapters/secondary/prisma/prisma-order.repository.ts` (uses the mapper, generated client, and a `$transaction` on save).
7. **Run the checkpoint:** `pnpm build`.

### Products adapters

| Path | Purpose |
|---|---|
| `src/products/infrastructure/adapters/secondary/in-memory-product.repository.ts` | `InMemoryProductRepository extends ProductRepository`: a `Map<string, Product>` keyed by id. Implements `findById`, `findBySku` (compares with `Sku.equals`), `findAll`, `save`, `delete`. Zero setup. |
| `src/products/infrastructure/adapters/secondary/prisma/product.mapper.ts` | Row ↔ domain conversion. Defines `ProductRow` (Prisma `Decimal` prices) and `ProductWriteRow` (dollar strings). `toProductDomain(row)` converts `Decimal.toFixed(2)` → `Money.fromDollars` and creates `new Sku`. `toProductPersistence(product)` uses `toDollars()`. |
| `src/products/infrastructure/adapters/secondary/prisma/prisma-product.repository.ts` | `PrismaProductRepository extends ProductRepository`, constructed with a `PrismaClient`. `findById`/`findBySku` use `findUnique`; `findAll` orders by SKU ascending; `save` upserts by id; `delete` uses `deleteMany` (no-op if missing). |

### Orders adapters

| Path | Purpose |
|---|---|
| `src/orders/infrastructure/adapters/secondary/in-memory-order.repository.ts` | `InMemoryOrderRepository extends OrderRepository`: stores whole `Order` aggregates in a `Map`; implements `findById`, `findAll`, `save`. |
| `src/orders/infrastructure/adapters/secondary/prisma/order.mapper.ts` | Row ↔ aggregate conversion. Defines `OrderRow`/`OrderLineRow` with `Prisma.Decimal` and write-row shapes with strings. `toOrderDomain(row)` rebuilds `Order` and `OrderLine`s with `Money`/`Quantity`; `toOrderPersistence(order)` flattens the aggregate to strings/numbers. |
| `src/orders/infrastructure/adapters/secondary/prisma/prisma-order.repository.ts` | `PrismaOrderRepository extends OrderRepository`. `findById`/`findAll` include lines ordered by `productId`; `save` upserts the order row, deletes existing lines, and re-inserts current lines inside one `$transaction`, so an aggregate is never half-saved. |

### Rules every adapter must follow

- Prisma types (`PrismaClient`, `Prisma.Decimal`, row types) stay strictly inside `infrastructure/adapters/secondary/prisma/`. They must not leak into domain, application, or HTTP layers.
- Mappers are the only place that converts `Decimal` ↔ `Money` and row shapes ↔ domain entities.
- In-memory adapters are kept even though Prisma exists: they let the whole app run without a database and make port/adapter swapping visible.
- Secondary adapter classes do not need `@Injectable()`; the module `useFactory` constructs them explicitly.

### Checkpoint

```powershell
pnpm build
```

The project compiles. Persistence round-trips are verified in Step 10 integration tests.

---

## Step 8 — Build the primary HTTP adapters (driving side)

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `src/products/infrastructure/adapters/primary/http/dto/` | `create-product.dto.ts`, `change-price.dto.ts`, `product.response.ts` |
| `src/products/infrastructure/adapters/primary/http/` | `products-exception.filter.ts`, then `products.controller.ts` |
| `src/orders/infrastructure/adapters/primary/http/dto/` | `create-order.dto.ts`, `add-order-line.dto.ts`, `order.response.ts` |
| `src/orders/infrastructure/adapters/primary/http/` | `orders-exception.filter.ts`, then `orders.controller.ts` |

**Goal:** expose HTTP routes that translate requests into use-case calls. Controllers contain no business rules.

Each HTTP adapter is thin: DTO validation checks **shape**, response mappers flatten entities to JSON, exception filters translate domain errors to HTTP status codes, and controllers call use cases.

**Build in this order** (same pattern per module: **DTOs → response mapper → exception filter → controller**)

1. `src/products/infrastructure/adapters/primary/http/dto/create-product.dto.ts` — create first; it exports `DOLLARS_DTO_PATTERN`, which the next DTO reuses.
2. `src/products/infrastructure/adapters/primary/http/dto/change-price.dto.ts`
3. `src/products/infrastructure/adapters/primary/http/dto/product.response.ts`
4. `src/products/infrastructure/adapters/primary/http/products-exception.filter.ts`
5. `src/products/infrastructure/adapters/primary/http/products.controller.ts` — injects the product use cases and uses the filter.
6. `src/orders/infrastructure/adapters/primary/http/dto/create-order.dto.ts`
7. `src/orders/infrastructure/adapters/primary/http/dto/add-order-line.dto.ts`
8. `src/orders/infrastructure/adapters/primary/http/dto/order.response.ts`
9. `src/orders/infrastructure/adapters/primary/http/orders-exception.filter.ts`
10. `src/orders/infrastructure/adapters/primary/http/orders.controller.ts`
11. **Run the checkpoint:** `pnpm build`.

### Products HTTP files

| Path | Purpose |
|---|---|
| `src/products/infrastructure/adapters/primary/http/dto/create-product.dto.ts` | `CreateProductDto`: `name`, `sku`, `costPrice`, `salePrice`. Uses `class-validator`: strings for name/SKU, `DOLLARS_DTO_PATTERN` (`^\d+(\.\d{1,2})?$`) for money. Shape only: malformed payloads become `400`; SKU format, name emptiness, and Price Floor remain domain rules. Also exports `DOLLARS_DTO_PATTERN` for reuse. |
| `src/products/infrastructure/adapters/primary/http/dto/change-price.dto.ts` | `ChangePriceDto`: `newPrice` string matching `DOLLARS_DTO_PATTERN`. |
| `src/products/infrastructure/adapters/primary/http/dto/product.response.ts` | `ProductResponse` interface + `toProductResponse(product)`: flattens `sku.value`, `Money.toDollars()` for prices. |
| `src/products/infrastructure/adapters/primary/http/products-exception.filter.ts` | `ProductsExceptionFilter`: catches product domain errors and maps them to HTTP: `ProductNotFoundError` → `404`, `SkuAlreadyExistsError` → `409`, `PriceFloorViolationError`/`InvalidSkuError`/`InvalidProductNameError`/`InvalidMoneyError` → `422`. Returns JSON `{ statusCode, error: exception.name, message }`. |
| `src/products/infrastructure/adapters/primary/http/products.controller.ts` | `ProductsController` at `@Controller('products')`, `@UseFilters(ProductsExceptionFilter)`. Injects the five product use cases. Routes: `POST /products` (201), `GET /products`, `GET /products/:id`, `PATCH /products/:id/price`, `DELETE /products/:id` (204). |

### Orders HTTP files

| Path | Purpose |
|---|---|
| `src/orders/infrastructure/adapters/primary/http/dto/create-order.dto.ts` | `CreateOrderDto`: `customerName` as a string. Emptiness is the domain's job. |
| `src/orders/infrastructure/adapters/primary/http/dto/add-order-line.dto.ts` | `AddOrderLineDto`: `productId` string, `quantity` integer. Range `1..999` is the domain `Quantity`'s job. |
| `src/orders/infrastructure/adapters/primary/http/dto/order.response.ts` | `OrderResponse`/`OrderLineResponse` + `toOrderResponse(order)`: flattens lines, computes `lineAmount()` with `toDollars()`, creates a `BulkDiscountPolicy`, and includes derived `subtotal`, `discount`, `total`. |
| `src/orders/infrastructure/adapters/primary/http/orders-exception.filter.ts` | `OrdersExceptionFilter`: maps `OrderNotFoundError`/`ProductNotFoundError` → `404`, `InvalidOrderStateError` → `409`, `OrderHasNoLinesError`/`InvalidCustomerNameError`/`InvalidQuantityError`/`InvalidMoneyError` → `422`. Returns the same JSON error shape. |
| `src/orders/infrastructure/adapters/primary/http/orders.controller.ts` | `OrdersController` at `@Controller('orders')`, `@UseFilters(OrdersExceptionFilter)`. Injects the seven order use cases. Routes: `POST /orders` (201), `GET /orders`, `GET /orders/:id`, `POST /orders/:id/lines` (201), `DELETE /orders/:id/lines/:productId` (200), `POST /orders/:id/place` (200 via `@HttpCode(HttpStatus.OK)`), `POST /orders/:id/cancel` (200 via `@HttpCode(HttpStatus.OK)`). |

### Controller pattern

Every controller method does only "HTTP → use case → response mapper":

```ts
@Post()
async create(@Body() dto: CreateProductDto) {
  const product = await this.createProduct.execute(dto);
  return toProductResponse(product);
}
```

### Rules every HTTP file must follow

- DTOs validate **shape** only. Domain validates meaning and enforces business rules.
- Response mappers own the JSON face of entities; the domain keeps getters/private state.
- Domain code never imports `HttpException` or Nest. Exception filters own the domain-error → HTTP-status translation.
- Controllers contain no business logic and never import repositories or Prisma.
- Global validation uses `ValidationPipe({ transform: true })`; it is registered in Step 9 via `APP_PIPE` so e2e tests get the same validation as the running app.

### Checkpoint

Controllers and DTOs compile: `pnpm build`. The app is not fully wired until Step 9.

---

## Step 9 — Wire the composition roots and boot the app

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `src/products/` | `products.module.ts` |
| `src/orders/` | `orders.module.ts` |
| `src/` | `app.module.ts` (replace the scaffold version), `main.ts` (replace the scaffold version) |

**Goal:** bind ports to adapters, register use cases and controllers, validate config, and start Nest. This is the only place where ports and adapters meet.

**Build in this order**

1. **`src/products/products.module.ts`** — wires `ProductsController`, the `ProductRepository` port → chosen adapter, and the five product use cases; exports `ProductRepository`.
2. **`src/orders/orders.module.ts`** — imports `ProductsModule` to receive the exported `ProductRepository` port; wires `OrdersController`, the `OrderRepository` port → chosen adapter, and the seven order use cases.
3. **`src/app.module.ts`** — replace the scaffold file: `ConfigModule.forRoot(...)`, import `ProductsModule` and `OrdersModule`, register the `APP_PIPE` validation pipe.
4. **`src/main.ts`** — replace the scaffold file: bootstrap only (create the app, shutdown hooks, read `PORT`, listen).
5. **Run the checkpoint:** build, then boot with `PERSISTENCE_DRIVER=memory`.

### File details

| Path | Purpose |
|---|---|
| `src/products/products.module.ts` | `ProductsModule`: imports `ConfigModule` and `PrismaModule`; registers `ProductsController`; provides the `ProductRepository` binding via `useFactory` (chooses `InMemoryProductRepository` when `PERSISTENCE_DRIVER === 'memory'`, otherwise `new PrismaProductRepository(prisma.client)`); registers all five product use cases; **exports `ProductRepository`** so Orders Module can inject the port. |
| `src/orders/orders.module.ts` | `OrdersModule`: imports `ConfigModule`, `PrismaModule`, and **`ProductsModule`** (to receive the exported `ProductRepository` port); registers `OrdersController`; binds `OrderRepository` with the same memory-vs-Prisma `useFactory`; registers all seven order use cases. |
| `src/app.module.ts` | Root module: `ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'], validate: validateEnv })`, imports `ProductsModule` and `OrdersModule`, and registers `{ provide: APP_PIPE, useValue: new ValidationPipe({ transform: true }) }`. Registering the pipe here rather than in `main.ts` ensures e2e tests that import `AppModule` get identical validation. |
| `src/main.ts` | Bootstrap only: `NestFactory.create(AppModule)`, `app.enableShutdownHooks()` so `PrismaService` disconnects on shutdown, read `PORT` from `ConfigService` with default `3000`, and `app.listen(port)`. |

### Port-to-adapter binding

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

`OrdersModule` contains the same pattern for `OrderRepository`.

### Rules for wiring

- Each feature module is the composition root for its own ports and use cases.
- `ProductsModule` exports `ProductRepository`; `OrdersModule` imports `ProductsModule`. Orders reads products only through the port.
- `AppModule` contains no business logic: config, feature modules, and global validation pipe only.
- `main.ts` contains no configuration logic beyond reading `PORT` and enabling shutdown hooks.
- `PERSISTENCE_DRIVER` is validated by `validateEnv()`; any value other than `prisma` or `memory` fails startup.

### Checkpoint

```powershell
pnpm build
$env:PERSISTENCE_DRIVER = 'memory'
pnpm start:dev
```

The app boots without a database in memory mode. With `PERSISTENCE_DRIVER=prisma`, it bootstraps only when `DATABASE_URL` is present and valid.

---

## Step 10 — Add integration and end-to-end tests

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| `test/support/` | `test-database.ts`, then `test-app.ts` (test helpers shared by the DB-backed tiers) |
| `test/integration/` | `prisma-product.repository.int-spec.ts`, `prisma-order.repository.int-spec.ts` |
| `test/` | `products.e2e-spec.ts`, `orders.e2e-spec.ts` |

**Goal:** prove the persistence adapters round-trip real domain objects, and prove the wired HTTP app behaves correctly end to end.

Unit tests (Steps 1–5) were written alongside each domain/use-case step. This step adds database-backed tiers and their safety helpers.

**Build in this order**

1. **Test database helper** — `test/support/test-database.ts` (resolves the test branch URL safely, creates a test client, exposes `resetDatabase`).
2. **Test app helper** — `test/support/test-app.ts` (boots the real `AppModule` against the test branch; uses `test-database.ts`).
3. **Integration tests** — `test/integration/prisma-product.repository.int-spec.ts`, then `test/integration/prisma-order.repository.int-spec.ts`.
4. **End-to-end tests** — `test/products.e2e-spec.ts`, then `test/orders.e2e-spec.ts`.
5. **Apply migrations to the test branch, then run all three tiers** (commands below).

### Test support files

| Path | Purpose |
|---|---|
| `test/support/test-database.ts` | Resolves the test database URL safely: `TEST_DATABASE_URL` from process env / `.env.local`, then `.env.test.local` `TEST_DATABASE_URL`, then `.env.test.local` `DATABASE_URL` (written by `neon env pull --branch test`). It **never** falls back to `.env.local`'s production `DATABASE_URL`. Exposes `createTestPrismaClient()` using `PrismaNeon`, and `resetDatabase(prisma)` which truncates `order_lines`, `orders`, `products` with `RESTART IDENTITY CASCADE`. Throws a clear error if no test URL is configured. |
| `test/support/test-app.ts` | Boots the real `AppModule` against the test branch. `createTestApp()` calls `testDatabaseUrl()` early (clear failure if missing), sets `DATABASE_URL = testDatabaseUrl()` and `PERSISTENCE_DRIVER = 'prisma'`, then **dynamically imports** `AppModule` after env vars are set (because `ConfigModule.forRoot()` runs at module evaluation). Compiles `Test.createTestingModule({ imports: [AppModule] })`, creates and initializes the Nest app, returns `{ app, prisma: createTestPrismaClient() }`. `closeTestApp()` closes the app and disconnects the test client. Re-exports `resetDatabase`. |

### Integration test files

| Path | Purpose |
|---|---|
| `test/integration/prisma-product.repository.int-spec.ts` | Tests `PrismaProductRepository` against the real test branch: save/read back with value objects intact; find by SKU (case normalized); update on save after `changePrice`; list ordered by SKU; delete including missing no-op; database unique SKU constraint. |
| `test/integration/prisma-order.repository.int-spec.ts` | Tests `PrismaOrderRepository`: save/read empty Draft; save/read lines with Price Snapshots and quantities; status change plus line replacement on save; list all orders with lines; unknown order returns `null`; composite primary key prevents duplicate lines per product at the database level. |

### End-to-end test files

| Path | Purpose |
|---|---|
| `test/products.e2e-spec.ts` | Boots the real `AppModule` via `createTestApp()` and exercises HTTP with Supertest: `POST /products` creates and returns dollar strings; normalizes `"8"`/`"12.5"` to `"8.00"`/`"12.50"`; malformed money returns `400`; duplicate SKU returns `409` with `SkuAlreadyExistsError`; malformed SKU and Price Floor violations return `422`; missing fields return `400`; `GET /products/:id` returns `200` or `404`; `PATCH /products/:id/price` updates or returns `422`; `DELETE /products/:id` returns `204` and subsequent GET returns `404`. |
| `test/orders.e2e-spec.ts` | Boots the real `AppModule` via `createTestApp()` and tests order HTTP behavior: create empty Draft (`201`); empty customer name `422`; add line snapshots price and computes line/subtotal/discount/total; repeated product merges and keeps original Price Snapshot even after catalog price changes; remove line; place empty order `422`; place 10-unit order applies Bulk Discount (`125.00 → 6.25 discount → 118.75`) and locks the order (further edits/place return `409`); cancel Placed order and second cancel `409`; unknown order/product `404`; invalid quantity `422`; list orders and missing order `404`; order remains intact after its product is deleted (Price Snapshot proof). |

### Shared test behavior

- Integration and e2e tests run with `fileParallelism: false` because they share one Neon test branch and truncate tables between tests.
- Every test resets the DB with `resetDatabase(prisma)` in `beforeEach`.
- `.env.test.local` is gitignored and holds only the test branch connection strings.
- `TEST_DATABASE_URL` can be set explicitly; it takes precedence.

### Test tier summary

| Tier | Command | Include pattern | Needs | Proves |
|---|---|---|---|---|
| Unit | `pnpm test` | `src/**/*.spec.ts` | nothing | Domain rules, value objects, use cases with fake ports; sub-second, no Nest, no DB. |
| Integration | `pnpm test:int` | `test/integration/**/*.int-spec.ts` | `TEST_DATABASE_URL` migrated | Prisma mappers/repositories round-trip entities; DB constraints hold. |
| E2E | `pnpm test:e2e` | `test/**/*.e2e-spec.ts` | `TEST_DATABASE_URL` migrated | Real `AppModule`, HTTP status codes, JSON shapes, Price Snapshots, discounts. |

### Commands

```powershell
pnpm db:deploy:test
pnpm test
pnpm test:int
pnpm test:e2e
```

`pnpm db:deploy:test` applies committed migrations to `.env.test.local`'s database before integration/e2e runs.

### Checkpoint

- All three tiers pass.
- The framework-independence proof remains `pnpm test`: no test needs Nest bootstrapping or a DB.

---

## Step 11 — Run the app and smoke test it

**📁 Folders for this step**

| Folder (from project root) | What you do there |
|---|---|
| project root (`NestJS-Hxg/`) | No files are created. You run the app from a terminal here and send HTTP requests to it. |

**Goal:** run the complete application manually and verify the main flow.

### With Neon + Prisma (default)

```powershell
pnpm install
pnpm db:generate
pnpm db:deploy
pnpm db:seed
pnpm start:dev
```

### Without any database (in-memory adapters)

```powershell
$env:PERSISTENCE_DRIVER = 'memory'
pnpm start:dev
```

`validateEnv()` allows missing `DATABASE_URL` when `PERSISTENCE_DRIVER=memory`. `PrismaService` is lazy and never touches the client in this mode. No seed is needed; create products through HTTP.

### Quick smoke test

```powershell
$p = Invoke-RestMethod -Method Post http://localhost:3000/products -ContentType application/json `
  -Body '{"name":"Coffee beans","sku":"COF-001","costPrice":"8.00","salePrice":"12.50"}'

$o = Invoke-RestMethod -Method Post http://localhost:3000/orders -ContentType application/json `
  -Body '{"customerName":"Ada Lovelace"}'

Invoke-RestMethod -Method Post "http://localhost:3000/orders/$($o.id)/lines" -ContentType application/json `
  -Body "{`"productId`":`"$($p.id)`",`"quantity`":10}"

Invoke-RestMethod -Method Post "http://localhost:3000/orders/$($o.id)/place"
```

Expected after adding 10 units at `"12.50"`:

- `lineAmount` = `"125.00"`
- `subtotal` = `"125.00"`
- `discount` = `"6.25"`
- `total` = `"118.75"`

### HTTP route map

**Products**

| Method | Route | Success | Main errors |
|---|---|---|---|
| `POST` | `/products` | `201` Product | `400` bad shape · `409` duplicate SKU · `422` domain rules |
| `GET` | `/products` | `200` Product[] | — |
| `GET` | `/products/:id` | `200` Product | `404` |
| `PATCH` | `/products/:id/price` | `200` Product | `404` · `422` Price Floor / bad money |
| `DELETE` | `/products/:id` | `204` | `404` |

**Orders**

| Method | Route | Success | Main errors |
|---|---|---|---|
| `POST` | `/orders` | `201` Order (Draft) | `422` invalid customer name |
| `GET` | `/orders` | `200` Order[] | — |
| `GET` | `/orders/:id` | `200` Order | `404` |
| `POST` | `/orders/:id/lines` | `201` Order | `404` · `409` not Draft · `422` bad quantity |
| `DELETE` | `/orders/:id/lines/:productId` | `200` Order | `404` · `409` not Draft |
| `POST` | `/orders/:id/place` | `200` Order | `404` · `409` not Draft · `422` no lines |
| `POST` | `/orders/:id/cancel` | `200` Order | `404` · `409` already Cancelled |

Full contract and JSON examples: [README.md](README.md) §2.

### Checkpoint

The smoke test returns `subtotal "125.00"`, `discount "6.25"`, and `total "118.75"`, and placing the order changes its status to `Placed`.

---

## Step 12 — Record domain vocabulary and decisions

**📁 Folders for this step**

| Folder (from project root) | What you create there |
|---|---|
| project root (`NestJS-Hxg/`) | `GLOSSARY.md`, `README.md`, `CLAUDE.md` |
| `docs/adr/` | `0001-price-snapshots-on-order-lines.md`, `0002-money-as-integer-cents-usd.md`, `0003-prisma-neon-behind-ports.md`, `0004-money-as-dollar-strings.md` |
| `docs/agents/` | `domain.md`, `issue-tracker.md` |

**Goal:** keep the language and architectural decisions written down so the code stays consistent as it grows.

**Build in this order**

1. **`GLOSSARY.md`** — write down the ubiquitous language first; it names the concepts the ADRs and README refer to.
2. **`docs/adr/`** — record the decisions in numbered order (`0001` → `0004`, with `0002` marked superseded by `0004`).
3. **`README.md`** — reference map of architecture, domain rules, HTTP contract, persistence, and test tiers.
4. **`docs/agents/` and `CLAUDE.md`** — guidance for agent workflows and project-level instructions.

### File details

| Path | Purpose |
|---|---|
| `GLOSSARY.md` | Ubiquitous language: Product, SKU, Cost Price, Sale Price, Price Floor, Order, Customer Name, Order Line, Price Snapshot, Line Amount, Order Status, Draft/Placed/Cancelled, Subtotal, Bulk Discount, Discount, Total, Money, Quantity. Use these terms in code, tests, and docs. |
| `docs/adr/0001-price-snapshots-on-order-lines.md` | Records why order lines snapshot the Sale Price when added: catalog price changes must not reprice existing orders, and deleting a product must not break historical orders. |
| `docs/adr/0002-money-as-integer-cents-usd.md` | Historical ADR: the earlier integer-cents approach. Marked superseded by ADR-0004. |
| `docs/adr/0003-prisma-neon-behind-ports.md` | Records why Prisma + Neon live behind repository ports and why in-memory adapters remain selectable via `PERSISTENCE_DRIVER`. |
| `docs/adr/0004-money-as-dollar-strings.md` | Current money decision: dollar strings at HTTP boundaries, `DECIMAL(10,2)` in PostgreSQL, exact fixed-point arithmetic inside `Money`. |
| `README.md` | Reference map of the architecture, domain rules, HTTP contract, persistence setup, and testing tiers. |
| `docs/agents/domain.md` | Guidance for agent workflows: read `GLOSSARY.md` and relevant ADRs before exploring or changing the domain. |
| `docs/agents/issue-tracker.md` | Local issue-tracking conventions for `.scratch/<feature>/` markdown specs and issues. |
| `CLAUDE.md` | Project-level instructions for agents working in this repository. |

### Checkpoint

New terms or decisions are recorded in `GLOSSARY.md` / `docs/adr/` instead of being hidden in code comments only.

---

## Architecture guardrails

### Dependency direction

```
HTTP controller ──▶ use case ──▶ domain entity / value object / domain service
                         │
                         ▼
                  repository port (abstract class)
                         ▲
                         │ implements
           Prisma adapter / in-memory adapter

Module composition root wires: port → chosen adapter
```

- Arrows point inward toward the domain.
- Domain and use cases never import adapters, Nest HTTP, or Prisma.
- Only `*.module.ts` names both a port and its concrete adapters.
- `orders` reads products through the exported `ProductRepository` port, not through products infrastructure.

### Best practices checklist

- **Start inside-out:** errors → value objects → entities → aggregate → domain services → ports → use cases → adapters → modules → HTTP.
- **Domain first, no frameworks.** If `domain/` imports `@nestjs/*` or Prisma, the architecture broke.
- **Ports are abstract classes** owned by the domain; they are both contracts and Nest DI tokens.
- **One use case per operation**, `@Injectable()`, depending only on ports; commands carry primitives.
- **Aggregate boundaries:** all changes to `Order` and its lines go through `Order`.
- **Value objects validate at construction** (`Sku`, `Money`, `Quantity`) so entities only receive valid values.
- **Money:** dollar strings at the edges, `DECIMAL(10,2)` in the DB, exact integer-hundredths arithmetic inside `Money`. Never use floats for money.
- **Keep persistence types contained:** Prisma `Decimal`, row interfaces, and mappers stay inside `infrastructure/adapters/secondary/prisma/`.
- **Errors are part of the domain language:** throw domain errors; map them to HTTP in exception filters.
- **DTOs validate shape, domain validates meaning.**
- **Config validated at boot:** invalid `PERSISTENCE_DRIVER`, bad `PORT`, or missing `DATABASE_URL` (in Prisma mode) fails fast.
- **Tests by tier:** pure domain/use-case tests for speed, integration for persistence/constraints, thin e2e for real wiring and HTTP contract.
- **Test behavior through public surfaces:** use cases and HTTP, not private methods. Add a rule → add a failing test at the lowest tier that can observe it.
- **Database safety:** integration/e2e tests only ever use the Neon test branch, never the production `DATABASE_URL`.
- **Document decisions:** update `GLOSSARY.md` and ADRs when a rule or money/persistence choice changes.

### Common mistakes to avoid

| Mistake | Why it hurts |
|---|---|
| Calling Prisma or a repository from an entity | Domain depends on infrastructure and cannot be tested without a DB. |
| Putting business rules in a controller | Rules are bypassed by any other adapter and duplicated over time. |
| Importing `@nestjs/*` or `PrismaClient` in `domain/` or `application/` | Dependency rule broken; framework leaks inward. |
| Importing the Products Prisma adapter from Orders | Cross-module coupling to infrastructure; use the `ProductRepository` port instead. |
| Storing subtotal/discount/total in the DB | Duplicated state drifts; derive them with `Order.totals(policy)`. |
| Reading the live product price for an order | Draft orders reprice silently; store a Price Snapshot on the line. |
| Using `number` for dollars | Floating-point drift; use `Money` and decimal strings. |
| Letting Prisma row types escape `secondary/prisma/` | Persistence shape leaks into domain/HTTP. |
| Skipping config validation | Misconfiguration appears as runtime errors instead of failing at boot. |
| Running DB tests against production | Tests truncate tables; always use the test branch. |
| Testing only end to end | Slow feedback and pressure to put logic in the wrong layer. |

### Smell tests

- If `domain/` imports `@nestjs/*` or Prisma, a layer collapsed.
- If you cannot unit-test a use case without booting Nest or a database, a layer collapsed.
- If a Prisma row type appears outside `infrastructure/adapters/secondary/`, the dependency rule is broken.
- If a controller contains an `if` about business state, move that decision into the domain or use case.
- If a second adapter for a port would require editing domain or use-case code, the port leaks infrastructure details.

---

*Reference implementation files to open alongside this guide:*
`src/shared/domain/value-objects/money.ts`,
`src/products/domain/entities/product.ts`,
`src/products/domain/repositories/product.repository.ts`,
`src/orders/domain/entities/order.ts`,
`src/orders/domain/services/bulk-discount-policy.ts`,
`src/products/products.module.ts`,
`src/orders/orders.module.ts`,
`test/support/test-app.ts`.
