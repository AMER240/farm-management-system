# Local verification record — 2026-12-21

**Runner:** AMER240 (project owner)  
**Environment:** Windows PowerShell, local checkout at `C:\Users\amers\Desktop\farm-management-system`  
**Branch / commit:** Not captured in the supplied terminal transcript. Do not infer that this run was on a particular SHA.  
**Scope:** Backend static checks, build and Jest tests; frontend typecheck, lint, Vitest tests and production build.

## Results

<escape> </escape>
| Area | Command | Result |
|---|---|---|
| Backend | `npm run lint` | Passed; ESLint reported no issues |
| Backend | `npm run build` | Passed; `nest build` completed |
| Backend | `npm test -- --runInBand` | **15/15 suites, 260/260 tests passed** |
| Frontend | `npm run typecheck` | Passed; Next.js route types generated and `tsc --noEmit` completed |
| Frontend | `npm run lint` | Passed; ESLint reported no issues |
| Frontend | `npm test` | **21/21 test files, 195/195 tests passed** |
| Frontend | `npm run build` | Passed; Next.js 16.5.1 production build completed, TypeScript check and static page generation completed |

**Total tests executed in this local run: 455 passed, 0 failed** (260 backend + 195 frontend). No integration-test command appears in the supplied terminal transcript, so the 124 PostgreSQL integration tests from the separate FE-08 QA run are not included in this local-run total.

## Separate verification evidence

- The project owner previously reported **26/26 manual UI checks passed** across Authentication & Users, Animals & Production, Fields & Crops, Inventory, Employee Tasks, Archive and the 375px responsive viewport. See the Smoke test log in [release-checklist.md](release-checklist.md). Manual checks are not included in the 455 automated-test count.
- Post-merge **Backend CI** passed on `main` at `4d8ec8b783542f1c5284dd3cd344832cb9aeec46`, Run [#50671160392](https://github.com/AMER240/farm-management-system/actions/runs/50671160392). Its steps include Prisma validation/generation, lint, build, unit tests, empty-database migrations, idempotent seed, API smoke tests and integration tests. This CI run is separate from the local PowerShell run.
- The FE-08 QA record dated 2026-12-16 reports 260 backend unit, 124 PostgreSQL integration and 195 frontend tests passing. Those historical results remain separate evidence and are not added again to the local run.

## Non-blocking observation

Vitest printed an informational jsdom environment initialization/performance note and suggested `pool: 'vmThreads'` or `isolate: false`. All 21 test files and 195 tests passed; the note is not a test failure. No configuration change is proposed based on this output alone.

## Limitations of this record

The pasted terminal output does not include `git rev-parse HEAD`, `git status --short`, Node/npm versions, or a local PostgreSQL integration-test command. Therefore this record intentionally does not claim a specific local commit, a clean working tree, or a newly executed local integration suite.

For a future reproducible record, capture:

```powershell
git rev-parse HEAD
git status --short
node --version
npm --version
```

Then retain the command output alongside the test logs.
