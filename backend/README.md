# Farm Management System – Backend

NestJS + Prisma + PostgreSQL REST API. All routes are under `/api/v1` (except `GET /health`).
Swagger UI: `http://localhost:3000/docs` (JSON: `/docs-json`).

## Modules in this branch

| Issue | Module | Routes |
|---|---|---|
| BE-05 | `src/crops` | `/fields`, `/crop-types`, `/plantings`, `/plantings/:id/harvests` |
| BE-06 | `src/inventory` | `/inventory/items`, `/inventory/movements`, `/inventory/alerts` |
| BE-07 | `src/tasks` | `/tasks`, `/tasks/:id/status`, `/tasks/:id/comments` |
| BE-08 | `src/reports` | `/reports/summary`, `/reports/production`, `/reports/harvest` |

API details and JSON examples for the frontend: [`docs/api`](../docs/api).

> **Shared foundation (to reconcile with BE-01 / BE-02).** Because `develop` had no backend
> yet, this branch contains a minimal foundation so the modules can build and be tested:
> config validation, `PrismaModule`, `GET /health`, Swagger, a global `ValidationPipe`, a CORS
> allowlist, and **token verification only** (`JwtAuthGuard`, `RolesGuard`, `@Roles`, `@CurrentUser`,
> `@Public`). Login, token issuing and user management belong to BE-02. The JWT payload contract is
> `{ sub: <userId>, role: 'ADMIN' | 'MANAGER' | 'WORKER' }` signed with `JWT_SECRET`.

## Setup

```bash
cd backend
cp .env.example .env          # set DATABASE_URL, JWT_SECRET, SEED_DEMO_PASSWORD
npm ci
npm run prisma:deploy         # apply migrations (or: npm run prisma:migrate in development)
npm run prisma:seed           # demo users, crop types, fields, inventory items
npm run start:dev
```

## Tests

```bash
npm run lint
npm run build
npm test                      # unit tests (business rules, permissions matrix, validation)

# Integration tests: real HTTP + PostgreSQL. ALL TABLES ARE TRUNCATED – use a throwaway database.
DATABASE_URL=postgresql://user:pass@localhost:5432/farm_test npm run prisma:deploy
DATABASE_URL=postgresql://user:pass@localhost:5432/farm_test npm run test:int
```

The integration suite covers: one active planting per field under 5 concurrent requests,
harvest date/cycle rules, 10 concurrent stock OUTs (never negative), transaction rollback,
worker task ownership, status transitions, report totals, inclusive date boundaries and an
empty database.

## Architecture and OOP/SOLID evidence

`controller → service → domain policy → repository → Prisma/PostgreSQL`

- **Repository pattern** – `*Repository` classes hide Prisma queries; services contain no SQL.
- **Strategy pattern** – `tasks/domain/task-transition.strategy.ts`: `WorkerTransitionStrategy`
  and `ManagerTransitionStrategy` decide which status changes a role may make.
- **Dependency inversion** – `reports/ports/*`: reports depend on `AnimalReportSource` and
  `ProductionReportSource` interfaces, not on the animals schema. BE-03/BE-04 plug in their
  implementations in `reports.module.ts`.
- **Single responsibility** – pure domain policies (`PlantingPolicy`, `StockPolicy`,
  `TaskAccessPolicy`, `ReportRange`) are unit-tested without a database.

## Data integrity (database level)

- Partial unique index `Planting_one_active_per_field` (`status IN ('PLANTED','GROWING')`).
- CHECK constraints: area > 0, growth days > 0, expected harvest ≥ planting, harvest quantity > 0,
  inventory quantities ≥ 0, movement quantity > 0.
- Stock OUT is a conditional `UPDATE … WHERE currentQuantity >= qty RETURNING …` inside the same
  transaction as the movement insert.
- Planting/harvest writes take a `SELECT … FOR UPDATE` lock on the field row.
