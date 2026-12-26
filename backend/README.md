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
| BE-09 | `src/app.setup.ts`, `src/auth/login-throttler.guard.ts`, `test/workflows.int-spec.ts`, CI | Security headers, login rate limit, cross-module workflow tests, delivery docs |

API details and JSON examples for the frontend: [`docs/api`](../docs/api), starting with the
[frontend handoff](../docs/api/frontend-handoff.md). Release steps: [release checklist](../docs/delivery/release-checklist.md).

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
The API validates these variables at startup and refuses to start with an invalid value.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | yes | – | PostgreSQL URL. The example matches the Compose database |
| `POSTGRES_PORT` | no | `5432` | Host port of the Compose database; keep it in sync with `DATABASE_URL` |
| `JWT_SECRET` | yes | – | Token signing secret. Use a random 32-byte hex value; never commit it |
| `JWT_EXPIRES_IN` | no | `1d` | Token lifetime (`30m`, `12h`, `1d`, …) |
| `PORT` | no | `3000` | API port |
| `CORS_ORIGIN` | no | none | Comma-separated frontend origins, e.g. `http://localhost:3001,https://farm.example`. Blank disables CORS |
| `LOGIN_RATE_LIMIT` | no | `10` | Login attempts per client IP per minute before `429` |
| `TRUST_PROXY` | no | `false` | Reverse proxies allowed to set the client IP via `X-Forwarded-For`: `false`, a hop count `1`–`5`, or comma-separated proxy IPs/CIDRs (`loopback`, `linklocal`, `uniquelocal` presets). `true` is rejected |
| `SEED_DEMO_PASSWORD` | for the seed | – | Password of the three demo users |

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

### Demo credentials

The seed creates `admin@farm.local` (ADMIN), `manager@farm.local` (MANAGER) and `worker@farm.local`
(WORKER), all with the `SEED_DEMO_PASSWORD` you chose, so no password is stored in the repository.
It also seeds every module: animals with health records and a week of milk/egg production, crop
types, fields with a growing and a harvested planting, inventory items with stock movements (one
below its minimum), and tasks for the demo worker. Reruns are safe: reference data is upserted,
history is only added where none exists, and existing records and passwords are kept. All modules share `prisma/schema.prisma` and `prisma/migrations/`.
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

`test/workflows.int-spec.ts` (BE-09) drives the critical workflows across modules with real
logins: roles, animal health → production → report totals, planting → harvest → report, concurrent
stock withdrawals, worker task ownership, the 400/401/403/404/409 error shape, security headers,
CORS, the login rate limit, and sensitive fields in the captured responses.
The OpenAPI check reads `/docs-json` and checks each documented operation's path prefix,
2xx response declaration and bearer requirement for protected routes. It does not send a
request to every documented endpoint.

The other integration suites cover: one active planting per field under 5 concurrent requests,
harvest date/cycle rules, 10 concurrent stock OUTs (never negative), transaction rollback,
worker task ownership, status transitions, production species/unit/date rules, report totals, inclusive date boundaries and an
empty database.

## Continuous integration

`.github/workflows/backend-ci.yml` runs on every pull request and push to `develop` and `main` that
touches `backend/`: Prisma validate, lint, build, unit tests, all migrations on an empty PostgreSQL 18,
the seed twice (idempotency), a smoke test of the built API with the seeded data, and the
integration tests.

## Security

- Passwords: Argon2id; responses are built by mappers that never include `passwordHash`.
- Every route needs a bearer JWT except `POST /api/v1/auth/login`, `GET /health` and `/docs`; roles
  are checked per route and re-read from the database on every request (deactivated users lose access).
- Login is rate-limited per client IP (`LOGIN_RATE_LIMIT`). By default (`TRUST_PROXY=false`) the IP
  is the TCP peer and `X-Forwarded-For` is ignored, so clients cannot spoof it; this is only reliable
  when clients connect to the API directly. Behind a reverse proxy every client would share the
  proxy's IP (one bucket for everyone), so set `TRUST_PROXY` to exactly the proxy in front of the
  API. Prefer its exact address (e.g. `TRUST_PROXY=10.0.0.5`) or a dedicated proxy subnet.
  All-address CIDRs (`/0`) are rejected. Use a hop count only if every path has the same
  trusted proxies and direct access is blocked. Configure the edge proxy to overwrite
  client-supplied forwarding headers.
- Global `ValidationPipe` with `whitelist` + `forbidNonWhitelisted`: unknown fields give 400. Ids are
  checked with `ParseUUIDPipe`. Request bodies over 100 kB are rejected (413).
- Helmet security headers; CORS only for the configured origins.

## Architecture and OOP/SOLID evidence

Full mapping of concepts, patterns and SOLID principles to code:
[docs/architecture/oop-solid.md](../docs/architecture/oop-solid.md).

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
- **Factory Method** – `reports/export/report-exporter.ts`: `CsvReportExporter` and
  `HtmlReportExporter` override `createWriter()`; `ReportExporter.export()` is shared.
- **State** – `crops/domain/planting-state.ts`: `PlantingCycle` delegates to `PlantedState`,
  `GrowingState`, `HarvestedState` or `CancelledState`.
- **Observer** – `inventory/domain/stock-observer.ts`: `StockChangeSubject` tells its observers
  about a committed movement; `LowStockObserver` logs when an item reaches its minimum.
- **Decorator (GoF)** – `reports/ports/production-report-source.decorator.ts`: wraps the production
  report source and logs slow queries.
- **NestJS decorators** – `@Auth(...roles)` (roles + Swagger security) and
  `@ConflictOnUnique(message)` (unique violation → 409).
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
