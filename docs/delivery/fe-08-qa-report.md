# FE-08 independent integration and QA

16 December 2026 · PR #42 · Issue #17 · `feature/fe-08-integration-qa`

Reviewed the 39-file change from develop `b48ba638b041b71eb27b6f9ecc021cc55b4153d3` to `59cf4482d123251b768dbc9d2e3a111273627d35`. Results below include follow-up fixes on the same branch.

## Findings and regression evidence

| Severity | Reproduction on the original code | Resolution |
|---|---|---|
| High | A worker passed an ownership check before reassignment committed. The status write checked only the old status, leaving IN_PROGRESS persisted even though a subsequent read denied access. Comment insertion also persisted a former owner's comment. | Lock the task row in the repository transaction before checking access and transitions. Write and construct the result inside that transaction. Both competing requests now return 403 with TODO and no comments. |
| Medium | Archived feed at zero quantity returned isLowStock=false yet appeared under lowStock=true for both archived=true and all. | Combine the complete alert predicate with the archive filter. Negate the same predicate for false. Correct the conflicting older test to query lowStock=false, consistent with both inventory and archiving guides. Clarify Swagger. |
| Medium | When the field request failed, planting details offered two harvest buttons. The backend still enforced archive rules. | Require explicit active field data, keep history visible and offer a retry. A component test failed with two actions before the fix and exercises successful recovery. |
| Low | A production GET of /ui-kit returned 200 with a streamed not-found marker. No component data exposure was demonstrated. | A production-only rewrite runs before page rendering. The HTTP assertion failed before the fix and now requires 404 without following redirects. |

The task tests hold an uncommitted reassignment and observe PostgreSQL blocking the competing HTTP request via pg_blocking_pids before committing. They verify persisted state as well as the response. The inventory tests exercise both boolean values. The service retains domain authorization and transition checks. Locking stays in the repository. No schema, dependency or public payload change.

## Environment and commands

Linux, Node 24.22.3, npm 11.19.1, Prisma 6.19.3, PostgreSQL 16.16, Next.js 16.5.1. A disposable loopback cluster on port 55438 held separate fe08_test and fe08_demo databases. DATABASE_URL and TEST_DATABASE_URL pointed at the isolated test database for integration tests. The demo API used the second database and temporary local secrets. No production data or credentials.

| Directory | Commands | Evidence |
|---|---|---|
| backend | `npm ci`, `npx prisma validate`, `npm run prisma:generate`, `npm run prisma:deploy` | Passed. Four migrations applied on each fresh database. |
| backend | `npm run prisma:seed` twice on the demo DB | Identical counts across all 12 models. 3 users, 2 fields, 3 crop types, 2 plantings, 1 harvest, 3 items, 4 movements, 3 tasks, 1 comment, 3 animals, 2 health and 14 production records. This checks duplicate creation by count. |
| backend | `npm run lint`, `npm run build`, `npm test -- --runInBand`, `npm run test:int` | Passed. 260/260 unit tests in 15 suites and 124/124 integrations in 6 suites. The StockMovement_test_reject_reason database error is deliberately triggered by the rollback test. |
| frontend | `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` | Passed. Baseline 194/194 and final 195/195 in 21 files. |
| frontend | `node scripts/check-ui-kit.mjs` with production server running | Passed, HTTP 404. |
| repository | `git diff --check`, `git diff --cached --check` | Passed. |

Initial `npm run test:int -- workflows` failed all four new regressions (13 passed). The first full run after the fixes passed 123/124 until the older archive assertion was aligned with the contract. The focused `npm test -- crops.test.tsx -t 'keeps history but hides'` failed before the harvest guard. Dependency installation emitted deprecation and peer warnings. Prisma 6 warned about package.json configuration deprecation.

## Live checks

Started `node dist/main` on 3000 with CORS for localhost:3001, and `node node_modules/next/dist/bin/next start -p 3001 -H 127.0.0.1` after building with NEXT_PUBLIC_API_MOCKS=false and NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1. Temporary Node smoke scripts used the transpiled frontend API client. Checks below passed.

- Auth and users — Three role logins, wrong password and unauthenticated 401, manager/worker user restrictions, admin create/edit/deactivate/reactivate and sole admin 409. A deactivated user’s token triggered the frontend 401 callback. Expired JWTs and concurrent last-admin protection were exercised by integration tests.
- Animals — Duplicate tag 409, edit, sick, active and sold transitions, health archive/filter/restore, decimal milk, fractional egg rejection, whole eggs, blocked new health and production after sale and readable history. Worker writes denied.
- Crops — Create/edit field and type, planting, blocked active field archive, two harvests, archived filters and restoration, blocked planting on archived parents and blocked late harvest on archived field.
- Inventory — IN and OUT, insufficient stock 409, unit protection, movement PATCH/DELETE 404, low-stock thresholds and alerts, archive/filter/restore, blocked new movements and worker writes.
- Tasks and reports — Assignment, worker scope, comments, forward transitions, reopening, reassignment and denied former-owner access. Compared employee counts against tasks, overdue and assigned totals against lists, dashboard animal and alert counts against source lists, one-day harvest totals against summary and production range length. Worker report access denied. Integration suites also check date boundaries and product units.

## Browser and accessibility

Playwright Core 1.66.0 with headless Chromium 156. Checked manager navigation through reports, animals, fields, crop types, plantings, tasks and inventory. Document width stayed within 1440, 375 and 390 CSS pixels on those seven views. Checked manager dashboard at desktop width, mobile drawer navigation, inventory dialog bounds at 375, Turkish required-field errors, login labels, Tab to password, Enter to submit and Escape to close. Worker landed on tasks without reports, dashboard or users links and lacked inventory creation. Admin opened users. Production /ui-kit displayed “Sayfa bulunamadı”.

Rapid navigation canceled Next prefetches and one in-flight tasks request and icon load. The intentional /ui-kit 404 produced a console resource error. No uncaught page exception was observed.

## Files changed in this follow-up

- Backend inventory — `src/inventory/dto/inventory-item.dto.ts`, `src/inventory/inventory.service.ts`.
- Backend tasks — `src/tasks/tasks.repository.ts`, `src/tasks/tasks.service.ts`, `src/tasks/tasks.service.spec.ts`.
- Backend integrations — `test/v1-compliance.int-spec.ts`, `test/workflows.int-spec.ts`.
- Frontend — `next.config.ts`, `scripts/check-ui-kit.mjs`, `src/components/crops/planting-detail-view.tsx`, `src/components/crops/crops.test.tsx`.
- Delivery — this report and `release-checklist.md`.

## Recommendation

**READY WITH MINOR LIMITATIONS.** No remaining local release blocker identified. Require independent review and green required GitHub checks on the pushed commit before merging. Browser coverage was sampled. CRUD and negative cases relied primarily on the live client and PostgreSQL suites. No physical mobile device, Safari, Firefox, screen reader, exhaustive keyboard audit or load test was run. The available local browser was Chromium. The browser checks do not certify accessibility conformance. Deployment proxy behavior and the existing dependency advisory decisions remain release checklist items.
