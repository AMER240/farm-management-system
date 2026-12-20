# UML Use Case Diagram

> Status: Reviewed requirements and backend capability baseline; owner review pending; FE-08 merged.
> Source: develop at c378744bb3bcdbbb8d0fdd075223365a4447f95c (2026-12-16).
> Requirements: [System Analysis PR #27](https://github.com/AMER240/farm-management-system/pull/27), revised commit 3f1dc04.
> Boundary: Farm Management System, one farm per installation.

## 1. UML model

PlantUML sources (actual UML use-case notation, not a flowchart):
- [Complete overview](overview.puml)
- [Livestock](livestock.puml)
- [Crops and inventory](crops-inventory.puml)
- [Access, tasks and reports](access-tasks-reports.puml)

The overview includes all 40 grouped user goals. Split views retain stable UC identifiers for readability. Render with PlantUML in an editor or local renderer; source files are authoritative. All four views rendered locally to SVG. The overview is intended for zooming. Use the three smaller diagrams for slides.

## 2. Actors and generalization

| Actor | Meaning |
|---|---|
| Farm User (abstract) | Common capabilities available to authenticated farm roles, plus sign-in |
| WORKER | Common capabilities and own-task access, forward status transitions and comments |
| MANAGER | Common capabilities plus operational writes, all-task management and aggregate reports |
| ADMIN | All manager capabilities plus user administration |

ADMIN specializes MANAGER; MANAGER and WORKER specialize the abstract Farm User. This is a UML capability hierarchy, not TypeScript inheritance or an additional database role. The actual roles are ADMIN, MANAGER and WORKER. WORKER is not a parent of MANAGER because own-task goals are scoped differently from manager all-task goals. System components (Next.js, NestJS, Prisma, PostgreSQL) are inside the boundary and are not external actors.

## 3. Use-case catalogue and traceability

All paths below are relative to /api/v1. Grouped labels represent user goals, not one use case per HTTP method. F = all three roles; M = ADMIN/MANAGER; A = ADMIN only; W = WORKER (own assigned tasks). Managers can perform equivalent operations on all tasks through UC-32, UC-35 and UC-36.

| ID | User goal | Access | Requirement | API evidence |
|---|---|---|---|---|
| UC-01 | Sign in | F | FR-01 | POST /auth/login |
| UC-02 | View own profile | F | FR-01 | GET /auth/me |
| UC-03 | View user accounts | A | FR-02 | GET /users, /users/:id |
| UC-04 | Create user account | A | FR-02 | POST /users |
| UC-05 | Edit account or role | A | FR-02 | PATCH /users/:id |
| UC-06 | Deactivate or reactivate account | A | FR-02 | PATCH /users/:id |
| UC-07 | View animals | F | FR-03 | GET /animals, /animals/:id |
| UC-08 | Register animal | M | FR-03 | POST /animals |
| UC-09 | Edit animal or change status | M | FR-03 | PATCH /animals/:id |
| UC-10 | View health history | F | FR-04 | GET /animals/:animalId/health-records |
| UC-11 | Record or correct health event | M | FR-04 | POST/PATCH /animals/:animalId/health-records (record ID for PATCH) |
| UC-12 | Archive health record | M | FR-04 | POST /animals/:animalId/health-records/:recordId/archive |
| UC-13 | Restore health record | M | FR-04 | POST /animals/:animalId/health-records/:recordId/restore |
| UC-14 | View production records and animal totals | F | FR-05 | GET /animals/:animalId/production-records (list, detail, summary) |
| UC-15 | Record or correct production | M | FR-05 | POST/PATCH /animals/:animalId/production-records (record ID for PATCH) |
| UC-16 | Delete erroneous production record | M | FR-05 | DELETE /animals/:animalId/production-records/:recordId |
| UC-17 | View fields and crop types | F | FR-06 | GET /fields, /crop-types (list/detail) |
| UC-18 | Create or edit field and crop type | M | FR-06 | POST/PATCH /fields, /crop-types (ID for PATCH) |
| UC-19 | Archive field or crop type | M | FR-06 | POST /fields/:id/archive, /crop-types/:id/archive |
| UC-20 | Restore field or crop type | M | FR-06 | POST /fields/:id/restore, /crop-types/:id/restore |
| UC-21 | View plantings and harvests | F | FR-07 | GET /plantings, /plantings/:id, /plantings/:id/harvests |
| UC-22 | Create or update planting cycle | M | FR-07 | POST /plantings, PATCH /plantings/:id |
| UC-23 | Record harvest | M | FR-07 | POST /plantings/:id/harvests |
| UC-24 | View inventory, movements and alerts | F | FR-08 | GET /inventory/items, /inventory/items/:id, /inventory/movements, /inventory/alerts |
| UC-25 | Create or edit inventory item | M | FR-08 | POST /inventory/items, PATCH /inventory/items/:id |
| UC-26 | Archive inventory item | M | FR-08 | POST /inventory/items/:id/archive |
| UC-27 | Restore inventory item | M | FR-08 | POST /inventory/items/:id/restore |
| UC-28 | Record stock movement | M | FR-08 | POST /inventory/movements |
| UC-29 | View own assigned tasks | W | FR-09 | GET /tasks, /tasks/:id |
| UC-30 | Advance own task status | W | FR-09 | PATCH /tasks/:id/status |
| UC-31 | View or add own task comments | W | FR-09 | GET/POST /tasks/:id/comments |
| UC-32 | View all tasks | M | FR-09 | GET /tasks, /tasks/:id |
| UC-33 | Create and assign task | M | FR-09 | POST /tasks |
| UC-34 | Edit task including reassignment | M | FR-09 | PATCH /tasks/:id |
| UC-35 | Advance or reopen any task | M | FR-09 | PATCH /tasks/:id/status |
| UC-36 | View or add comments on any task | M | FR-09 | GET/POST /tasks/:id/comments |
| UC-37 | Look up active assignees | M | FR-02, FR-09 | GET /users/assignable |
| UC-38 | View dashboard summary | M | FR-10 | GET /reports/summary |
| UC-39 | View production and harvest reports | M | FR-10 | GET /reports/production, /reports/harvest |
| UC-40 | View employee task report | M | FR-10 | GET /reports/tasks |

## 4. UML relationship decisions

Actor associations are undirected solid lines. Generalization uses a hollow triangle pointing at the general actor. The diagram deliberately does not add include or extend arrows: login is a separate goal and authenticated access is a precondition, not a login executed during every operation. Authorization, DTO validation and persistence are internal steps, not separate actor goals. Archive/restore are independent requested operations, not mandatory subflows of edits. Assignee lookup can support create/reassignment but is not a mandatory API call when an assignee is already known. No artificial include or extend is introduced solely to demonstrate notation.

## 5. Representative use-case specifications

| Use case | Preconditions | Success flow / outcome | Alternatives |
|---|---|---|---|
| UC-01 Sign in | Provisioned active account | Submit credentials; system verifies password and returns token/profile | Invalid or inactive account: 401; rate limit: 429 |
| UC-12 Archive health record | ADMIN/MANAGER; existing record under selected animal | Archive record; preserve relation; hide from default history | Already archived: unchanged; wrong parent/missing record: 404 |
| UC-22 Create planting | ADMIN/MANAGER; active field and crop type | Enter cycle data; system validates dates and active-cycle uniqueness; save planting | Archived resource, active cycle or overlap: 409; invalid dates: 400 |
| UC-23 Record harvest | ADMIN/MANAGER; eligible cycle and active field | Enter date and KG quantity; save event; first harvest closes cycle | Cancelled cycle, archived field or additional harvest with a newer non-cancelled cycle on the same field: 409; invalid quantity/date: 400 |
| UC-28 Record stock movement | ADMIN/MANAGER; active inventory item | Enter IN/OUT, quantity and reason; update balance and insert ledger atomically | Insufficient stock/archived item: 409; invalid quantity: 400 |
| UC-30 Advance own task | WORKER; assigned task | Select allowed forward status; system checks ownership and transition; persist status | Other user's task: 403; invalid/repeated transition: 409; reassigned before lock: 403 |
| UC-31 Add a comment | WORKER assigned to the task | Submit content. The service locks the task, checks the current assignee and saves the comment with the authenticated author in the same transaction. | Reassignment committed first gives 403 and no insert. Missing task gives 404. |
| UC-35 Advance/reopen task | ADMIN/MANAGER; existing task | Select valid forward or reverse transition; update completion timestamp | Invalid/repeated transition: 409 |
| UC-40 Employee report | ADMIN/MANAGER | Request current counts; display assigned/completed/open/overdue per employee | No data: empty list and zero totals; worker request: 403 |

Except sign-in, protected use cases require a valid token and active account. Missing resource may return 404; unauthorized role returns 403. Specific domain rules in FR-03–10 apply. These specifications describe backend contracts, not verified completed browser journeys.

## 6. Scope and verification

- BE-10 archive/restore and employee reporting are included in the required use-case model because backend endpoints exist; UI implementation was merged in FE-08.
- Animal terminal status changes are part of UC-09; no independent animal archive/restore exists. Production deletion is explicitly permitted for correction; health DELETE is a deprecated archive alias, not another goal.
- Inventory current-state views and alerts belong to UC-24; no separate inventory report endpoint. Harvest report is daily KG, not per-crop report. Per-animal production summaries are readable by workers; aggregate reports are not.
- No task delete, public registration, multi-farm tenancy, warehouse management, accounting, Recent Activities or automatic inventory additions from harvest/production.
- Sign-out is a client session action, not a server logout endpoint; the catalogue focuses on backend-supported functional goals. Health probe and Swagger are technical interfaces, not farm user goals.
- Controllers and role metadata for every functional module, TaskAccessPolicy and TaskTransitionPolicy were inspected at the pinned commit. Backend guards enforce authorization; UI checks are usability features. The documentation audit did not rerun application tests.
- FE-08 was merged in PR #42 and issue #17 closed. The QA report records 260 backend unit, 124 PostgreSQL integration and 195 frontend tests passing (579 total) at feature head 8606c8d; Backend CI passed on both that head and merged develop c378744 (run 49860211487). Real API and Chromium checks were reported; not every CRUD path was exercised in the browser, and cross-browser, physical-device, comprehensive accessibility and load testing were not performed. No tests were rerun during this documentation update. Both concurrency/filter findings were fixed and regression-tested; user goals and actor relationships remain unchanged.

Update the catalogue and diagram sources together if accepted requirements or backend contracts change.


Evidence: [FE-08 QA report](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md); [merged develop CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487).
