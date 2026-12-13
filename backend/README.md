# Farm Management System – Backend

NestJS + Prisma + PostgreSQL REST API. Module routes use the `/api/v1` prefix.
`GET /health` and Swagger at `/docs` are public.

## Modules in this branch

| Issue | Module | Routes |
|---|---|---|
| BE-02 | `src/auth`, `src/users` | `/auth/login`, `/auth/me`, `/users`, `/users/:id`, `/users/assignable` |
| BE-03 | `src/animals` | `/animals`, `/animals/:id`, `/animals/:id/health-records`, `/animals/:id/health-records/:recordId` |
| BE-04 | `src/production` | `/animals/:animalId/production-records`, `.../summary`, `.../:recordId` |
| BE-05 | `src/crops` | `/fields`, `/crop-types`, `/plantings`, `/plantings/:id/harvests` |
| BE-06 | `src/inventory` | `/inventory/items`, `/inventory/movements`, `/inventory/alerts` |
| BE-07 | `src/tasks` | `/tasks`, `/tasks/:id/status`, `/tasks/:id/comments` |
| BE-08 | `src/reports` | `/reports/summary`, `/reports/production`, `/reports/harvest` |

API details and JSON examples for the frontend: [`docs/api`](../docs/api).

> Log in with `POST /api/v1/auth/login` and send the returned access token as a bearer token.
> Protected requests use the user's current role and active status. See the
> [auth and users API contract](../docs/api/auth-users.md).

## Setup

Use Node.js 22 with npm and start Docker with the Compose plugin available. Start in the repository root.

```bash
node --version
npm --version
docker compose version
cd backend
cp .env.example .env
node -p 'require("node:crypto").randomBytes(32).toString("hex")'
```

Set `JWT_SECRET` in `backend/.env` to the generated value and choose a `SEED_DEMO_PASSWORD`.
The provided `DATABASE_URL` matches the local Compose database. If port 5432 is already in use,
change both `POSTGRES_PORT` and the port in `DATABASE_URL`. The API listens on `PORT` (3000 by
default) and uses `JWT_EXPIRES_IN` (default `1d`). List allowed frontend origins in `CORS_ORIGIN`,
separated by commas, for example `http://localhost:3001,https://farm.example`. A blank list disables CORS.

Run the setup commands from `backend/`.

```bash
docker compose up -d --wait db
npm ci
npm exec -- prisma validate
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run start:dev
```

Open [Swagger UI](http://localhost:3000/docs) or run `curl -fsS http://localhost:3000/health`
from another terminal to see `{"status":"ok"}`. Swagger JSON is at `/docs-json`.
Use your configured API port if you changed `PORT`.

The seed creates `admin@farm.local`, `manager@farm.local`, and `worker@farm.local` with the
chosen password, plus demo crop types, fields, and inventory items. Reruns preserve existing
records and passwords. All modules share `prisma/schema.prisma` and `prisma/migrations/`.
New users, including new seed records, use Argon2id. A successful login upgrades an existing
demo user's scrypt hash using the same password.

## Tests

Run the checks from `backend/`.

```bash
npm run lint
npm run build
npm test -- --runInBand
```

Integration tests truncate application tables. They require an explicit `TEST_DATABASE_URL`
whose database name ends in `_test`. Run the first command once to create the disposable database
and use your configured host port in the URL below.

```bash
docker compose exec -T db createdb -U farm farm_management_test
farm_test_url='postgresql://farm:farm@127.0.0.1:5432/farm_management_test?schema=public'
DATABASE_URL="$farm_test_url" npm run prisma:deploy
TEST_DATABASE_URL="$farm_test_url" npm run test:int
```

The integration suite covers: one active planting per field under 5 concurrent requests,
harvest date/cycle rules, 10 concurrent stock OUTs (never negative), transaction rollback,
worker task ownership, status transitions, production species/unit/date rules, report totals, inclusive date boundaries and an
empty database.

## Architecture and OOP/SOLID evidence

`controller → service → domain policy → repository → Prisma/PostgreSQL`

- **Repository pattern** – `*Repository` classes hide Prisma queries; services contain no SQL.
- **Strategy pattern** – `tasks/domain/task-transition.strategy.ts`: `WorkerTransitionStrategy`
  and `ManagerTransitionStrategy` decide which status changes a role may make.
- **Domain model** – `animals/domain/animal.ts`: the `Animal` class owns the status life cycle
  (`changeStatus`, archive on SOLD/DECEASED) and the birth/record date rules; its state only
  changes through its methods.
- **Ports and adapters** – `animals/animals.repository.ts`: services depend on the
  `AnimalsRepository` / `HealthRecordsRepository` interfaces through injection tokens
  (`ANIMALS_REPOSITORY`, `HEALTH_RECORDS_REPOSITORY`); the Prisma classes are adapters.
- **Strategy pattern** – `production/domain/production-strategy.ts`: `MilkProductionStrategy` and
  `EggProductionStrategy` (sharing the abstract `BaseProductionStrategy` template) validate and
  aggregate each product; `ProductionStrategyRegistry` picks one by product type.
- **Dependency inversion** – `reports/ports/*`: reports depend on `AnimalReportSource` and
  `ProductionReportSource` interfaces, not on the animals schema. BE-03 provides
  `PrismaAnimalReportSource`; BE-04 provides `PrismaProductionReportSource` via `ProductionModule`.
- **Single responsibility** – pure domain policies (`PlantingPolicy`, `StockPolicy`,
  `TaskAccessPolicy`, `ReportRange`, `ProductionPolicy`) are unit-tested without a database.

## Data integrity (database level)

- Partial unique index `Planting_one_active_per_field` (`status IN ('PLANTED','GROWING')`).
- CHECK constraints: area > 0, growth days > 0, expected harvest ≥ planting, harvest quantity > 0,
  inventory quantities ≥ 0, movement quantity > 0, non-blank animal tag and diagnosis,
  production quantity > 0, production unit matches product, whole eggs.
- `Animal.tagNumber` is unique (stored trimmed and upper-case). Animal status changes are a
  compare-and-set `UPDATE … WHERE status = <previous>`; health and production records reference
  their animal with `ON DELETE RESTRICT` (animals are archived, never deleted).
- Stock OUT is a conditional `UPDATE … WHERE currentQuantity >= qty RETURNING …` inside the same
  transaction as the movement insert.
- Planting/harvest writes take a `SELECT … FOR UPDATE` lock on the field row.
