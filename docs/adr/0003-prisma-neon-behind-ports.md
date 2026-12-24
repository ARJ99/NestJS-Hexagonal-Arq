# Prisma + Neon behind repository ports, with env-switchable in-memory adapters

Persistence uses Prisma ORM against a Neon-hosted PostgreSQL database, but the Prisma client, schema and row-to-entity mappers live only in each module's `infrastructure/adapters/secondary/prisma/`. The Nest module binds each repository port to either the Prisma adapter or the in-memory adapter based on `PERSISTENCE_DRIVER` (default `prisma`), so the domain and use cases never know which store is behind the port.

**Considered Options**: removing the in-memory adapters once Prisma landed (cleaner production code, but loses the zero-setup run and the visible "swap one binding" lesson this repository exists to teach); using Prisma-generated types as domain entities (couples the domain to the ORM and breaks the dependency rule).

**Consequences**: unit tests need no database; repository integration tests and e2e tests need the Neon `test` branch via `TEST_DATABASE_URL`, while the app runs against the `production` branch via `DATABASE_URL`; schema changes go through Prisma Migrate.
