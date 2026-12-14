# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

Farm Management System (Çiftlik Yönetim ve Otomasyon Sistemi): a university Software Design and Architecture project covering livestock, crops, inventory and employee tasks. Demonstrating OOP, SOLID, Repository and Strategy patterns is an explicit goal, so keep those structures visible.

**Check which branch has the code before assuming something doesn't exist.** As of 2026-12-11, `main` and `develop` contain only docs and placeholder folders. The backend lives on unmerged, stacked branches:

- `feature/backend-be05-be08`: crops, inventory, tasks, reports
- `feature/backend-be01-foundation`: the above plus backend foundation
- `feature/backend-be02-auth-users`: the above plus auth, users and RBAC (the most complete)

The animals and production modules (BE-03/BE-04) have not been started. The frontend is also stacked: `feature/frontend-setup` (FE-01), `feature/frontend-fe02-auth-users`, `feature/frontend-fe04-dashboard-reports`, then `feature/frontend-fe03-animals` (the most complete). The animal pages follow issues #3 and #4 and have only run against mocks. The backend sections below describe `feature/backend-be02-auth-users`; update this section as branches merge.

## Git workflow

- Branch `feature/<area>-<task>` from `develop` and open PRs into `develop`. `main` only receives stable milestones from `develop`.
- `.github/CODEOWNERS` makes `@AMER240` the owner of every path on `main`.
- Work is tracked as GitHub issues (`BE-xx`) with an owner and acceptance criteria; there are no sprints. PRs use the template: `Closes #`, API/schema impact, testing evidence, and Swagger/migrations updated where needed.

## Frontend

Next.js App Router in `frontend/`; `frontend/README.md` explains how to build a page with the shared pieces. Run from `frontend/`:

```bash
npm run dev                           # http://localhost:3001 (the backend uses 3000)
npm run lint && npm run typecheck && npm test && npm run build
npm test -- src/lib/format.test.ts    # one test file
```

- UI text is Turkish, code is English. Enum labels and badge colours live in `src/lib/labels.ts`.
- Data is fetched in the browser through `src/lib/api` (`api`, `useApiQuery`). The bearer token is kept in memory only, so never fetch protected data in Server Components or store the token.
- Everything in `src/app/(app)/` is behind `AuthGate`. Menu entries and the roles that may open a page are in `src/lib/navigation.ts`.
- Reuse `src/components/ui`; `/ui-kit` on the dev server shows every component in use.
- `NEXT_PUBLIC_API_MOCKS=true` serves `src/mocks` instead of the backend, in development only. The client must keep its inline `process.env.NODE_ENV` check, which is what removes the mocks from production builds.
- `cacheComponents` is off on purpose; the reason is in `next.config.ts`.
- This Next.js version is newer than most training data. Check `node_modules/next/dist/docs/` before relying on remembered APIs.

## Backend commands

Run from `backend/` (Node 22, npm, Docker). First-time setup: copy `.env.example` to `.env` and set `JWT_SECRET` and `SEED_DEMO_PASSWORD`, which are blank in the example.

```bash
docker compose up -d --wait db
npm ci
npm run prisma:generate
npm run prisma:deploy      # apply migrations
npm run prisma:seed        # demo data; admin@, manager@, worker@farm.local
npm run start:dev          # Swagger at http://localhost:3000/docs

npm run lint
npm run build
npm test                                   # unit tests (src/**/*.spec.ts)
npm test -- plantings.service              # one unit test file
npm test -- -t "part of the test name"     # by test name
npm run prisma:migrate -- --name <name>    # create a migration after a schema change
```

Integration tests (`test/*.int-spec.ts`) run against a real PostgreSQL and **truncate the application tables**. They refuse to start unless `TEST_DATABASE_URL` names a database ending in `_test`:

```bash
docker compose exec -T db createdb -U farm farm_management_test   # once
url='postgresql://farm:farm@127.0.0.1:5432/farm_management_test?schema=public'
DATABASE_URL="$url" npm run prisma:deploy
TEST_DATABASE_URL="$url" npm run test:int                         # append `-- auth-users` for one file
```

These use bash syntax; in PowerShell set `$env:TEST_DATABASE_URL` first.

## Backend architecture

A modular monolith: one NestJS module per domain under `src/`, all sharing a single `prisma/schema.prisma`. Schema sections are owned by different issues/developers, so coordinate schema changes before creating a migration.

Request flow: `controller → service → domain policy → repository → Prisma`.

- **Domain policies** (`*/domain/`) hold business rules as pure classes, unit-tested without a database. They throw Nest HTTP exceptions directly.
- **Repositories** own Prisma queries and raw SQL. Services open `prisma.$transaction` and pass `tx` into repository methods.
- **Mappers** (`*.mapper.ts`) convert Prisma rows to response DTOs; never return rows directly. API names can differ from columns, e.g. `User.fullName`/`isActive` are exposed as `name`/`active`.
- **Task status changes** use role-keyed strategies in `tasks/domain/task-transition.strategy.ts`. Add a strategy rather than role conditionals.
- **Reports** depend on the interfaces in `reports/ports/`, not on the animals schema. `reports.module.ts` currently binds `Empty*` sources, so animal and production figures are empty until BE-03/BE-04 replace those providers.

### Auth

`JwtAuthGuard` and `RolesGuard` are global (`common/auth/auth-guards.module.ts`): every route needs a token unless marked `@Public()`, and a route without `@Roles(...)` is open to any active user. The guard reloads the user on each request, so the database role applies, not the one in the token. Row-level rules, such as workers seeing only their own tasks, belong in the service/policy.

### Concurrency and integrity

These invariants rely on specific write paths; don't replace them with read-then-write logic:

- `InventoryItem.currentQuantity` changes only through stock movements, using a conditional `UPDATE ... RETURNING` in the same transaction as the movement insert. Movements are immutable; correct one with an opposite movement.
- Planting and harvest writes lock the field row (`SELECT ... FOR UPDATE`). One active planting per field is also enforced by a partial unique index.
- Task status updates are conditional on the previously read status and return 409 if it changed.
- The partial index and CHECK constraints exist only in the migration SQL, not in `schema.prisma`. Review generated migrations so they aren't dropped.

### API conventions

The full contract is in `docs/api/`, which the frontend works from; update it along with endpoint changes.

- Routes are under `/api/v1`, except `/health` and `/docs`.
- Decimals are strings in JSON: use `@IsDecimalString`, `decimalToString` and `Prisma.Decimal`, never JS floats.
- Calendar dates are `YYYY-MM-DD` in UTC; use the helpers in `common/validation/date-only.ts`.
- Lists return `{ items, total, page, limit }` via `PaginationQueryDto`, `toSkipTake`, `paginated` and `@ApiPaginatedResponse`.
- Unknown request properties are rejected with 400, so every accepted field needs a validated DTO property.
- Business conflicts (duplicates, insufficient stock, invalid transitions) return 409; use `rethrowUnique` for unique violations.
- Fields, crop types, inventory items and health records are never physically deleted: they have `archivedAt` and `POST …/archive` / `…/restore`. Use `common/archive/archive.ts` (`ArchivableListQueryDto`, `archivedWhere`, `toArchiveState`, `ArchivePolicy.assertActive`) and check the archive state under the same row lock as the write it blocks. See `docs/api/archiving.md`.
- App-wide HTTP setup goes in `app.setup.ts`, which `main.ts` and the integration tests share.
