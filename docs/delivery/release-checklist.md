# Release checklist (BE-09)

How the backend moves from feature branches to `main`. Nothing is merged without review
(CODEOWNERS requires AMER240).

## 1. Merge order into `develop`

The backend PRs were stacked and merged bottom-up into `develop` after review:
#19 (BE-05..BE-08) → #20 (BE-01) → #21 (BE-02) → #28 (BE-03) → #29 (BE-04). PR #30 (BE-09) targets
`develop` directly. Each PR needs a green **Backend CI** run and AMER240's review before merging.

## 2. Verify `develop` from a clean clone

CI does all of this on every PR; repeat it once by hand before the release.

```bash
git clone https://github.com/AMER240/farm-management-system.git && cd farm-management-system
git switch develop && cd backend
cp .env.example .env            # set JWT_SECRET and SEED_DEMO_PASSWORD
docker compose down -v          # start from an empty database
docker compose up -d --wait db
npm ci && npm run prisma:generate
npm run prisma:deploy           # all migrations on an empty database
npm run prisma:seed && npm run prisma:seed   # seed is idempotent
npm run lint && npm run build && npm test -- --runInBand
docker compose exec -T db createdb -U farm farm_management_test
farm_test_url='postgresql://farm:farm@127.0.0.1:5432/farm_management_test?schema=public'
DATABASE_URL="$farm_test_url" npm run prisma:deploy
TEST_DATABASE_URL="$farm_test_url" npm run test:int
npm run start:dev
```

Manual smoke test in Swagger (`/docs`, use **Authorize** with the login token):

- [ ] Log in as admin, manager and worker (`*@farm.local`); a wrong password gives 401
- [ ] Worker cannot create an animal (403) and only sees their own tasks
- [ ] Add a health record and a milk record to `TR-0001`; dashboard production total grows
- [ ] Mark an animal SOLD; a new production record gives 409
- [ ] Harvest an active planting; `/reports/harvest` shows it
- [ ] An OUT movement larger than the stock gives 409 and the balance is unchanged
- [ ] No response contains `passwordHash`
- [ ] Frontend runs against this API with `CORS_ORIGIN` set to its origin

## 3. Frontend–Backend E2E & Smoke Test Checklist (`NEXT_PUBLIC_API_MOCKS=false`)

Run with PostgreSQL and the seeded backend on `http://localhost:3000/api/v1` and the frontend on
`http://localhost:3001` (`frontend/.env.local` has `NEXT_PUBLIC_API_MOCKS=false`):

1. **Automated frontend verification (from `frontend/`):**
   - [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` all pass with zero errors.
   - [x] Verify `/ui-kit` returns `404` when running a production build (`npm run start`).
2. **Authentication & Fail-Closed Access:**
   - [ ] Unauthenticated visit to `/fields`, `/inventory`, or `/tasks` redirects to `/login` without flashing write buttons.
   - [ ] Sign in as `admin@farm.local`, `manager@farm.local`, and `worker@farm.local` using `SEED_DEMO_PASSWORD` from `backend/.env`.
   - [ ] Wrong password returns `401` with Turkish error feedback and clears the password input; exceeding `LOGIN_RATE_LIMIT` shows the Turkish `429` rate-limit message.
   - [ ] Reloading the browser clears the in-memory JWT and returns to `/login`.
3. **User Management (`ADMIN` only):**
   - [ ] `ADMIN` can create a user (client validates 8–128 char password), edit details, and deactivate/reactivate another account.
   - [ ] Attempting to demote or deactivate the last active `ADMIN` fails with `409` inside the dialog.
   - [ ] `MANAGER` and `WORKER` do not see `/users` in the sidebar and receive a `403` error state if opening `/users` directly.
4. **Fields, Crop Types, Plantings & Archiving (BE-05 / BE-10):**
   - [ ] `ADMIN`/`MANAGER` can create/edit fields and crop types, start a planting, and record a harvest (history stays preserved and totals update without `Number` arithmetic).
   - [ ] Archiving a field with an active `PLANTED`/`GROWING` planting fails with `409` inside the confirmation dialog.
   - [ ] Archiving an idle field (`POST /fields/:id/archive`) and a crop type hides them from the default `Aktif` filter, displays the `"Arşivlendi"` badge under `Arşivlenenler`/`Tümü`, keeps historical plantings readable, and restores cleanly (`POST .../restore`).
   - [ ] Archived fields and crop types are excluded from new planting dropdowns, `"Yeni ekim"` / `"Hasat ekle"` are blocked on archived fields, and API `409` responses render inside the modal.
   - [ ] `WORKER` sees fields, crop types, plantings, and harvests as strictly read-only.
5. **Inventory & Immutable Stock Movements (BE-06 / BE-10):**
   - [ ] `ADMIN`/`MANAGER` can create/edit items (no direct balance input; `PIECE` items enforce whole numbers) and record `IN`/`OUT` movements; balances and `/inventory/alerts` refresh automatically.
   - [ ] Movement history has no edit or delete actions; an `OUT` exceeding balance warns in the form and handles server `409`.
   - [ ] Archiving an inventory item (`POST /inventory/items/:id/archive`) removes it from `/inventory/alerts`, displays the `"Arşivlendi"` badge, keeps movement history readable, excludes it from `StockMovementForm` (blocking new `IN`/`OUT` movements), and restores cleanly.
   - [ ] `WORKER` sees inventory, alerts, and movement history as strictly read-only.
6. **Tasks & Comments (BE-07):**
   - [ ] `ADMIN`/`MANAGER` creates and edits tasks using active assignees (`GET /users/assignable`, never `/users`), filters by status/priority/assignee/overdue/due date, and can reopen a `DONE` task.
   - [ ] `WORKER` sees only own tasks, moves status forward (`TODO → IN_PROGRESS → DONE`), cannot reopen `DONE` tasks, and adds comments; `403`/`404` responses keep the server state (no unrolled-back optimistic updates).
7. **Animals, Health, Production, Dashboard & Reports (BE-03 / BE-04 / BE-08 / BE-10):**
   - [ ] `ADMIN`/`MANAGER` can add and edit animals; tags are stored upper-case and a duplicate tag returns `409` inside the dialog.
   - [ ] Status changes offer only allowed transitions (`ACTIVE ↔ SICK`, `ACTIVE`/`SICK → SOLD`/`DECEASED`); a `SOLD`/`DECEASED` animal is read-only and blocks new health and production records, while existing records stay correctable.
   - [ ] Archiving a health record (`POST /animals/:id/health-records/:recordId/archive`) hides it from the default `Aktif` filter, shows it with the `"Arşivlendi"` badge under `Arşivlenenler`/`Tümü`, and `"Geri yükle"` restores it. Health records have no delete action; production records keep delete.
   - [ ] Milk is recorded in litres (max 3 decimals) and eggs as whole pieces; record dates before the birth date or in the future are refused.
   - [ ] Dashboard shows the seeded figures; `/reports` shows harvest and production charts for the chosen range and the employee task report (`GET /reports/tasks`), which ignores the range.
   - [ ] `WORKER` has no dashboard or reports in the menu (`/reports/tasks` returns `403`) and sees animals, health (including the archive filter) and production as strictly read-only.
8. **Responsive & Mobile Smoke Test:**
   - [ ] At mobile viewport width (`375px`), navigation collapses into the mobile drawer menu, tables scroll horizontally without page overflow, and modals/dialogs remain usable inside the viewport.

### Smoke test log

Record each run: date, branch and commit, who ran it, what passed and what was not covered.

| Date | Branch / commit | By | Covered | Result | Not covered |
|---|---|---|---|---|---|
| 2026-12-16 | `feature/fe-08-integration-qa` @ `00e4f21` | reyyandemir07 | Section 7 against the seeded API (`NEXT_PUBLIC_API_MOCKS=false`): `MANAGER` dashboard and reports (including the employee task report), health record archive → `Arşivlenenler` → restore on `TR-0001`, production list; `WORKER` menu without dashboard/reports, read-only health tab with archive filter, `403` on `/reports/tasks`; health tab at `390px` without horizontal overflow. API checked directly: archive/restore `200`, `archived=false/true/all` counts, `WORKER` archive `403`. Automated: typecheck, lint, 194 tests, build | Pass, no console errors | `ADMIN` login (same permissions as `MANAGER`), animal create/edit and status flow against the real API (covered by unit tests with mocks), sections 3–6 and 8 |
| 2026-12-16 | `feature/fe-08-integration-qa` from `59cf448` plus QA fixes | Codex | [Independent QA evidence](fe-08-qa-report.md) · PostgreSQL migrations and two seeds, live API for three roles, Chromium at 1440/375/390, production `node scripts/check-ui-kit.mjs` | 260 unit, 124 integration and 195 frontend tests passed. Both builds, lint, typecheck and production 404 passed | Physical devices, other engines, full screen-reader and load testing |

## 4. Release `develop` → `main`

1. Open a PR from `develop` to `main` titled `release: vX.Y.Z`, listing the merged PRs.
2. Wait for **Backend CI** and a review from AMER240.
3. Merge, then tag: `git tag vX.Y.Z && git push origin vX.Y.Z`.

## Known risks

| Risk | Details | Decision |
|---|---|---|
| `npm audit` reports 4 high-severity package findings from 2 advisories | `deepmerge-ts` < 8.0.0 ([GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx), stack exhaustion on recursive merges) and `effect` ≤ 3.22.0 ([GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw), ReDoS in `Schema.TemplateLiteral`), pulled in through `@prisma/config` by the Prisma 6 CLI (`prisma`). The locked versions are `deepmerge-ts@7.1.5` and `effect@3.21.0`. The other two findings are inherited by `@prisma/config` and `prisma`. Restrict CLI configuration and schema inputs to trusted sources | Deferred. The current npm audit recommends Prisma 7, a major upgrade (new config file, client generator and driver adapter changes) that touches every module and needs its own PR and full regression run. Re-check `npm audit` before each release |
| Login rate limit behind a proxy | The limit is per client IP. With the default `TRUST_PROXY=false` it is only reliable when clients connect directly; behind a reverse proxy all clients share one bucket until `TRUST_PROXY` names that proxy | Set `TRUST_PROXY` for any deployment behind a proxy (see backend README, Security) |
| In-memory rate-limit store | Counters live in the API process; they reset on restart and are not shared between instances | Fine for the single-instance course deployment |

## Secrets

- Never commit `.env`. `.gitignore` excludes it; `.env.example` holds only placeholders.
- CI uses throwaway values defined in `.github/workflows/backend-ci.yml`.
- For a deployed demo, use a new random `JWT_SECRET` (`node -p 'require("node:crypto").randomBytes(32).toString("hex")'`)
  and a demo password that is not used anywhere else.
