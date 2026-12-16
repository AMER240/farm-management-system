# System Analysis and Requirements

> Status: Revised requirements baseline — pending PR review; FE-08 merged  
> Project: Farm Management System (Çiftlik Otomasyonu)  
> Course: Yazılım Tasarımı ve Mimarisi  
> Stack: NestJS, Next.js (React), TypeScript, PostgreSQL, Prisma  
> Team size: 5  
> Delivery window: 8 weeks  
> Reviewed implementation baseline: `develop` at `c378744bb3bcdbbb8d0fdd075223365a4447f95c` (2026-12-16)

## 1. Problem Definition

A farm manages two connected operational areas: livestock and crop cultivation. When animal records, health events, production, fields, planting cycles, harvests, inventory, and employee work are tracked separately or manually, it becomes difficult to maintain consistent information, follow daily operations, monitor resources, and produce reliable summaries.

The Farm Management System is intended to provide one application through which authorized farm users can maintain these records, record operational activity, assign work, and review summarized information.

This project is an academic medium-scope system. It is not intended to be a full ERP, accounting, e-commerce, IoT, or veterinary diagnostic platform.

## 2. Project Objectives

1. Centralize the farm's livestock and crop records.
2. Record animal health and production history.
3. Manage fields, crop types, planting cycles, and harvest records.
4. Track inventory items and stock movements.
5. Assign operational tasks to employees and follow their status.
6. Provide role-based access to protect operational data.
7. Present useful dashboard summaries and date-filtered reports.
8. Demonstrate object-oriented design, modular architecture, design patterns, and software design principles in a working application.

## 3. Scope

### 3.1 In Scope

- Authentication and user/role management.
- Livestock records and animal status.
- Animal health records.
- Animal production records.
- Field records and crop type catalogue.
- Planting cycles and harvest records.
- Inventory catalogue, stock-in/stock-out movements, and low-stock alerts.
- Employee task assignment, status changes, and comments.
- Dashboard summaries and operational reports.
- Validation, authorization, error handling, and automated tests.
- Responsive web interface for the system's core workflows.

### 3.2 Out of Scope for This Delivery

The following are not baseline requirements unless the instructor or team explicitly approves a scope change:

- Financial accounting, payroll, invoicing, and tax management.
- Sales, purchasing, suppliers, and customer relationship management.
- IoT sensors, automatic irrigation, GPS tracking, and hardware integration.
- AI-based animal disease diagnosis or crop prediction.
- Native Android/iOS applications.
- Multi-farm tenancy and cross-farm data isolation. Each farm uses its own deployment/installation; one system instance manages one farm only.
- Public user registration or public-facing marketplace.
- Recent Activities / general activity log in V1.
- Automatic stock movements from harvest or animal production; inventory entries are recorded separately.

## 4. Stakeholders and Actors

| Actor | Description | Main responsibilities |
|---|---|---|
| Administrator | System administrator | Manage users and roles; access and manage all system modules. |
| Manager | Farm manager | Manage farm records, operations, inventory, employee tasks, and reports. |
| Worker | Farm employee | View permitted operational information, access assigned tasks, update allowed task status, and comment on tasks. |

The permission matrix in Section 7.12 reflects the reviewed backend controllers, role guards and task ownership policies. Frontend role and real API checks are recorded in the FE-08 QA report.

## 5. Functional Requirements

### FR-01 Authentication and Access Control
- Active users shall authenticate with email and password and receive a bearer access token.
- Protected requests shall verify the token and the current database role and account status.
- Invalid credentials, expired tokens and inactive accounts shall be rejected; insufficient role permissions shall be denied.
- Public registration is not supported. Administrators provision accounts.
- Login attempts shall be rate-limited.

### FR-02 User Management
- ADMIN shall create, view, update, deactivate and reactivate accounts; roles are ADMIN, MANAGER and WORKER.
- Accounts have a unique email, name, password hash, role and active flag. Emails are normalized; passwords are never stored as plaintext or returned in profiles.
- The last active ADMIN shall not be deactivated or demoted. There is no user deletion workflow.
- ADMIN and MANAGER may obtain a restricted list of active assignable users (ID, name and role) for task assignment, not unrestricted user administration.
- Role changes and deactivation shall take effect on subsequent protected requests.

### FR-03 Animal Management
- ADMIN/MANAGER shall register and edit animals; WORKER shall have read access.
- Required attributes: unique normalized tag number, type, birth date and gender; name is optional. New animals start ACTIVE.
- Supported types and statuses are defined in Section 7.1.
- ACTIVE and SICK may transition to each other or to SOLD or DECEASED. The latter two are terminal archival states; animals are never physically deleted.
- Archived animals cannot be edited or receive new health/production records. Existing history remains accessible subject to the record-specific correction rules.
- Birth date cannot be in the future or after the earliest existing health or production record; type cannot change while production records exist.
- D-01: no independent animal archive/restore workflow or special erroneous-registration archival state in V1.

### FR-04 Animal Health Records
- ADMIN/MANAGER shall create and correct health records linked to an animal; all roles may view permitted history.
- Required: diagnosis and record date. Treatment and notes are optional. The date must be between birth and the current UTC date.
- Health records shall be archived/restored rather than physically deleted. Archived rows and parent relations remain preserved; default lists exclude archived rows and explicit filters expose them.
- Existing health records may be corrected, archived or restored even when the parent animal is archived; new records for archived animals are forbidden.
- Archive and restore are idempotent; the deprecated DELETE endpoint archives rather than removes the record.

### FR-05 Animal Production Records
- ADMIN/MANAGER shall create, correct and remove erroneous production records; all roles may read records and animal-level summaries.
- Each record identifies one animal, product, positive quantity, fixed unit, record date and optional notes.
- MILK is measured in LITER for cattle, sheep and goats; EGGS in PIECE for chickens, with whole-number quantities. Milk quantities may have up to three decimal places.
- Product/species and product/unit compatibility shall be validated. Record dates shall be between birth and today (UTC).
- Archived animals shall receive no new production records; existing records remain correctable.
- D-02: authorized permanent deletion of an erroneous production record is permitted; the health-record soft-delete rule does not extend to production.
- Aggregates shall group by product and unit, never combine incompatible units.

### FR-06 Field and Crop Catalogue
- ADMIN/MANAGER shall create, view and update fields and crop types; WORKER has read access.
- Fields have unique name, positive area in hectares and optional location; crop types have unique name and positive integer expected growth days.
- Fields and crop types shall support archive/restore with historical relationships retained and explicit archived filters.
- A field with an active planting cannot be archived. Archived fields cannot accept new plantings or harvests.
- Archived crop types cannot be used for new plantings; existing cycles may continue.
- Archived names remain reserved; permitted corrections and historical reads remain available.

### FR-07 Planting and Harvest
- ADMIN/MANAGER shall manage planting cycles linked to a field and crop type and record harvests; WORKER has read access.
- Planting records include planting date, expected harvest date, status and optional notes. The expected date defaults to planting date plus crop growth days and cannot precede planting.
- A field may have at most one active cycle (PLANTED or GROWING). The new planting date must be on or after both the latest non-cancelled planting date and the latest harvest date on the field.
- Allowed manual transitions are PLANTED to GROWING and PLANTED/GROWING to CANCELLED; first harvest automatically sets HARVESTED.
- HARVESTED and CANCELLED are terminal states; only notes may be corrected on closed cycles.
- D-03: multiple harvests per cycle are supported; additional harvests require an unarchived field with no newer non-cancelled planting. A later cancelled planting alone does not block another harvest.
- Harvests have positive quantity in KG (up to three decimal places), date between planting and today (UTC), and optional notes. CANCELLED cycles cannot be harvested.
- Field subdivisions and automatic inventory additions are outside V1.

### FR-08 Inventory
- ADMIN/MANAGER shall maintain inventory items and record movements; WORKER may read items, movements and alerts.
- Items have unique name, category, unit, nonnegative minimum quantity and current quantity. New balances start at zero; opening balances use an IN movement.
- Categories: FEED, SEED, FERTILIZER, MEDICINE, OTHER. Units: KG, LITER, PIECE. PIECE quantities and thresholds must be whole numbers.
- IN/OUT movements contain positive quantity, reason, creator, timestamp and resulting balance. Balance and immutable movement shall be committed atomically; corrections use compensating movements.
- Stock shall never become negative, including concurrent writes. Direct balance editing is forbidden; units cannot change once movements exist.
- Items shall support archive/restore; archived items preserve history, accept no new movements and do not contribute to low-stock alerts.
- Low stock means an active item with current quantity less than or equal to its minimum. The `lowStock=false` filter includes archived items if the archive filter permits them.
- V1 uses one shared inventory; warehouses, transfers and automatic production/harvest stock updates are out of scope.

### FR-09 Employee Tasks
- ADMIN/MANAGER shall create, edit and assign tasks to active users, and access all tasks; WORKER shall access only tasks assigned to them.
- Tasks have title, assignee, creator, priority (LOW, MEDIUM, HIGH), status (TODO, IN_PROGRESS, DONE), optional description and optional due date.
- A new task starts TODO; an initial due date cannot be before today (UTC). Due dates can be corrected or cleared.
- All authorized roles may advance TODO to IN_PROGRESS to DONE. Only ADMIN/MANAGER may move IN_PROGRESS to TODO or reopen DONE to TODO or IN_PROGRESS.
- Invalid and repeated status transitions shall be rejected; completion time is set on DONE and cleared on reopening.
- All authorized roles may read/add comments within their task access scope. Comment authorship is retained.
- Overdue means not DONE, with a due date strictly before today (UTC); missing dates and tasks due today are not overdue.
- Status changes must be confirmed by the server; concurrent status conflicts shall not silently overwrite another status change.

### FR-10 Dashboard and Reports
- ADMIN/MANAGER only may access the farm dashboard and aggregate reports.
- Dashboard indicators: animal totals (including archived animals) by type and status, non-archived field count, active plantings and status counts, production totals by product/unit, harvest total KG and count, active low-stock items, task totals by status and overdue count.
- D-04: production and harvest reports shall provide daily series and totals for an inclusive UTC date range. Production is grouped by product and unit; harvest is grouped by date in KG, not by crop type.
- Default date range is the last 30 days; ranges exceeding 366 days or reversed ranges are invalid. Current-state metrics ignore the date range.
- Inventory quantities and low-stock information are current-state views through inventory endpoints and the dashboard; no separate historical inventory report endpoint is required.
- The employee task report is current-state: total assigned, completed (DONE), open and overdue counts per employee and overall. It includes all active users and inactive users with assigned tasks; users with no tasks have zero counts.
- Empty datasets shall return appropriate zero counts and empty collections. Reports shall not aggregate incompatible units.
- Recent Activities is postponed and not a V1 acceptance requirement.

## 6. Non-Functional Requirements

### NFR-01 Security
- Protected API routes shall require authentication.
- Role authorization shall be enforced by the backend; frontend route guards are not a security boundary.
- Secrets and credentials shall be supplied through environment variables and excluded from version control.
- Passwords shall be stored using a suitable password-hashing algorithm.
- API input shall be validated and errors shall not expose secrets or stack traces.

### NFR-02 Data Integrity
- Relational constraints and foreign keys shall preserve valid relationships.
- Quantities and areas shall use suitable decimal types where fractional values are possible.
- Stock movements shall update balances atomically.
- Invalid or conflicting operations shall fail without leaving partial data changes.

### NFR-03 Maintainability and Design Quality
- Backend responsibilities shall be separated into modules and layers.
- Business rules shall not be placed in controllers or UI components.
- Dependencies shall be structured to support low coupling and high cohesion.
- OOP, SOLID, DRY, KISS, YAGNI, and selected design patterns shall be demonstrated by real code and documented with rationale.

### NFR-04 Usability
- Core workflows shall have clear validation and feedback.
- The interface shall provide loading, empty, success, and error states.
- The interface shall be usable on common desktop and mobile viewport sizes.
- Turkish shall be the primary interface language; English may be provided as an additional language if time permits.

### NFR-05 Reliability and Testability
- Core business rules and authorization behavior shall have automated tests.
- Critical database operations shall be tested for consistency and failure cases.
- The application shall provide a health endpoint for basic service checks.

### NFR-06 Documentation
- Setup instructions, environment variables, API documentation, architecture decisions, and UML diagrams shall be maintained in the repository.
- Documentation shall reflect the implemented system, not only the original plan.

## 7. Confirmed Domain Decisions

### 7.1 Animal Types and Attributes
| Concept | V1 values |
|---|---|
| AnimalType | COW, CHICKEN, SHEEP, GOAT |
| AnimalGender | FEMALE, MALE |
| AnimalStatus | ACTIVE, SICK, SOLD, DECEASED |
| Required animal fields | tagNumber, type, birthDate, gender |
| Optional animal field | name |

COW represents cattle in the current model. Tag numbers are normalized to uppercase and unique. SOLD and DECEASED archive the animal permanently as a domain state, not a physical deletion. An independent animal restore workflow is not included (D-01). Other animal types and guard dogs are outside V1.

### 7.2 Animal Production Types and Units
| ProductType | ProductionUnit | Supported AnimalType | Quantity |
|---|---|---|---|
| MILK | LITER | COW, SHEEP, GOAT | Positive decimal, up to 3 decimal places |
| EGGS | PIECE | CHICKEN | Positive whole number |

Wool, meat, slaughter and sales/customer management are excluded. SOLD only records an animal status. Authorized production corrections may include permanent deletion (D-02); no new production is accepted for archived animals.

### 7.3 Health Record Lifecycle
Health records support corrections and reversible soft deletion through archive/restore, including records of archived animals. Archived records remain linked and continue to constrain valid birth dates. Normal health-record workflows never physically delete records.

### 7.4 Harvest Lifecycle
PlantingStatus values: PLANTED, GROWING, HARVESTED, CANCELLED. The first harvest sets HARVESTED and closes the active cycle. For additional harvests, FR-07 applies. `PlantingsRepository.hasNextPlanting` compares creation timestamps on the same field and excludes cancelled cycles. CANCELLED cycles cannot be harvested (D-03). Harvest quantity uses KG; field area uses hectares.

### 7.5 Field Planting Restriction
Only PLANTED and GROWING count as active. One active planting per field is enforced by application rules and a partial unique database index. Subdivision management is excluded.

### 7.6 Inventory Location Model
One shared inventory, with no warehouse transfers or automatic harvest/production stock additions. InventoryCategory: FEED, SEED, FERTILIZER, MEDICINE, OTHER. InventoryUnit: KG, LITER, PIECE. StockMovementType: IN, OUT. Movements are immutable and preserve their resulting balances.

### 7.7 Dashboard and Reporting Baseline
D-04 adopts the current report contracts in FR-10. Production and harvest use date ranges; other metrics describe current state. Harvest reports are daily totals in KG, not grouped by crop. Inventory is exposed through operational views and dashboard alerts. Employee task reporting includes totals, completed, open and overdue tasks by employee. Recent Activities and financial reports are excluded.

### 7.8 Deployment and Localization Scope
One deployment manages one farm. Turkish is the primary UI language; English localization is optional, not a V1 release blocker.

### 7.9 Media and Image Handling
Image uploads and media management are not required for V1.

### 7.10 Account Provisioning and Authentication
ADMIN provisions accounts. Authentication uses email/password and bearer tokens; backend checks the current role and active status for protected requests. The last active ADMIN is protected from deactivation or demotion.

### 7.11 Core Record Lifecycle
| Resource | Archive mechanism | Restore | Restrictions |
|---|---|---|---|
| Animal | SOLD or DECEASED terminal state | No | No edits or new health/production records |
| Health record | Nullable archivedAt | Yes | Preserves history; corrections allowed |
| Field | Nullable archivedAt | Yes | Cannot archive with active planting; no new planting/harvest while archived |
| Crop type | Nullable archivedAt | Yes | No new planting while archived; existing cycles continue |
| Inventory item | Nullable archivedAt | Yes | No new stock movements while archived; excluded from alerts |

For the four BE-10 resources, archive/restore is idempotent and retains existing relations; the first archival timestamp is retained until restore. List filters support active-only (default), archived-only and all records. Existing field, crop and item detail/history references remain readable. Catalogue names are reserved across active and archived rows. Permitted corrections remain possible. Production records use the separate D-02 correction rule; users use account activation rather than archival.

### 7.12 Role Permission Baseline
| Capability | ADMIN | MANAGER | WORKER |
|---|---|---|---|
| Login and own profile | Yes | Yes | Yes |
| User administration | Manage | None | None |
| Restricted active assignee lookup | Yes | Yes | None |
| Animals | Manage | Manage | Read |
| Health records incl. archive/restore | Manage | Manage | Read |
| Production records incl. correction/deletion | Manage | Manage | Read |
| Fields/crops incl. archive/restore | Manage | Manage | Read |
| Planting/harvest | Manage | Manage | Read |
| Inventory incl. archive/restore/movements | Manage | Manage | Read items, movements, alerts |
| Task creation/editing/assignment | Yes | Yes | None |
| Task list/detail/comments | All tasks | All tasks | Own assigned tasks only |
| Task status | Forward and reopen | Forward and reopen | Forward only, own tasks |
| Dashboard and aggregate reports | Read | Read | None |

Manage means only operations supported by the applicable domain rules, not unrestricted deletion or state changes. The matrix is verified against controller role metadata, RolesGuard, JwtAuthGuard and task access/transition policies at the reviewed commit. FE-08 reports verification of all three roles against the real API.

### 7.13 Task Status Transitions
| From | ADMIN/MANAGER | WORKER (own tasks) |
|---|---|---|
| TODO | IN_PROGRESS | IN_PROGRESS |
| IN_PROGRESS | TODO, DONE | DONE |
| DONE | TODO, IN_PROGRESS | None |

TaskPriority values: LOW, MEDIUM, HIGH. Repeating the same status is invalid. Due dates and overdue calculations follow FR-09.

## 8. Business Rules and Constraints

1. Authentication requires an active account; authorization uses current role and task ownership.
2. New assignments require an active assignee; historical assignments are retained.
3. The current balance changes atomically with each movement and cannot become negative. Each ledger entry retains its immutable balanceAfter value.
4. Required operational relationships shall be retained, with no ordinary physical deletion of animals, health records, fields, crop types or inventory items.
5. Positive movement, harvest and production quantities must use their defined units; zero inventory balances and minimum thresholds are valid.
6. A field has at most one active planting. Harvest and planting dates and terminal states follow FR-07.
7. Animal and record lifecycle rules follow FR-03–05, including the explicit production correction exception.
8. Archived catalogue records cannot be used for the new operations specified in FR-06 and FR-08; historical reads remain available.
9. Task transitions and ownership are enforced on the server; overdue uses UTC date-only semantics.
10. The system is a single-farm web application using NestJS, Next.js/React, TypeScript, Prisma and PostgreSQL.
11. Delivery is by a five-person team within the eight-week academic schedule.
12. Scope and permissions follow Sections 3 and 7; frontend restrictions are not a substitute for server authorization.

## 9. Implementation Status and Remaining Verification

The four decisions D-01–D-04 are accepted by the project owner. The animal fields, types, production units, planting rules, inventory model, role baseline and report scope are no longer open assumptions.

| Area | Reviewed status at baseline | Remaining work |
|---|---|---|
| BE-01–BE-10 | Merged | Maintain regression coverage |
| FE-01–FE-08 | Merged; 8/8 closed | Final demo and release review |
| BE-10 UI | Archive/restore, historical access and employee report implemented in FE-08 | Preserve verified behavior |
| FE-08 (#17) | Closed, PR #42 merged | Document residual QA limitations |
| Academic documentation | Drafts prepared | Owner review, final export and submission |

FE-08 was merged in PR #42 and issue #17 closed. The QA report records 260 backend unit, 124 PostgreSQL integration and 195 frontend tests passing (579 total) at feature head 8606c8d; Backend CI passed on both that head and merged develop c378744 (run 49860211487). Real API and Chromium checks were reported; not every CRUD path was exercised in the browser, and cross-browser, physical-device, comprehensive accessibility and load testing were not performed. No tests were rerun during this documentation update.

Verification findings resolved in PR #42:
- Inventory filtering now uses the full active-only lowStock predicate for positive and negative filters; archived items are not low stock. Regression tests cover combined filters.
- Task status and comment mutations acquire a task row lock inside a transaction, recheck current ownership and perform the mutation under the lock. PostgreSQL tests reproduce reassignment and verify rejection with 403 and no unauthorized write.
- Harvest actions fail closed if field verification fails; production UI-kit returns HTTP 404.

Instructor-specific formatting and final release approval remain to be confirmed.

Evidence: [FE-08 QA report](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md); [merged develop CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487).

## 10. Acceptance Criteria and Requirements Traceability

### 10.1 Functional traceability
All API paths below are relative to /api/v1. Source paths refer to the reviewed develop commit; test files are evidence locations, not newly executed results. FE-08 is the shared UI acceptance task for every functional requirement.

| ID | Work item / API evidence | Backend source and test evidence | Acceptance check |
|---|---|---|---|
| FR-01 | BE-02 / auth/login, auth/me | auth/auth.controller.ts; common/auth/jwt-auth.guard.ts; auth/auth.spec.ts; test/auth-users.int-spec.ts | Valid login; reject bad credentials, inactive account and stale permissions |
| FR-02 | BE-02 / users, users/assignable | users/users.controller.ts; users/users.repository.ts; users/users.service.spec.ts; test/auth-users.int-spec.ts | Admin manages accounts; manager only restricted lookup; protect last active admin |
| FR-03 | BE-03 / animals | animals/domain/animal.ts; animals/animals.service.spec.ts; test/animals.int-spec.ts | Unique tag, valid dates/statuses, archived history and blocked new records |
| FR-04 | BE-03, BE-10 (#31, PR #32) / animals/:id/health-records | animals/health-records.service.ts; animals/health-records.service.spec.ts; test/v1-compliance.int-spec.ts | Archive, restore, filters, corrections and retained relations |
| FR-05 | BE-04 / animals/:id/production-records | production/domain/production-strategy.ts; production/production.service.spec.ts; test/production.int-spec.ts | Species/unit/date validation, whole eggs, correction and removal |
| FR-06 | BE-05, BE-10 / fields, crop-types | crops/fields.controller.ts; crops/crop-types.controller.ts; crops/crops-archive.spec.ts; test/v1-compliance.int-spec.ts | Archive/restore and history; reject new use of archived resources |
| FR-07 | BE-05 / plantings, plantings/:id/harvests | crops/domain/planting-policy.ts; crops/plantings.repository.ts; crops/plantings.service.spec.ts; test/workflows.int-spec.ts | One active cycle, valid dates/statuses, additional harvests with no newer non-cancelled cycle |
| FR-08 | BE-06, BE-10 / inventory/items, inventory/movements, inventory/alerts | inventory/inventory.service.ts; inventory/inventory.service.spec.ts; test/v1-compliance.int-spec.ts; test/workflows.int-spec.ts | Atomic IN/OUT, insufficient stock rejection, archive/restore and alerts |
| FR-09 | BE-07, FE-07 (PR #34) / tasks, tasks/:id/status, tasks/:id/comments | tasks/domain/task-access.policy.ts; tasks/domain/task-transition.strategy.ts; tasks/tasks.service.spec.ts; tasks/tasks.repository.ts; test/workflows.int-spec.ts | Role/ownership, forward/reopen transitions, comments, overdue and status conflict |
| FR-10 | BE-08, BE-10 / reports/summary, reports/production, reports/harvest, reports/tasks | reports/reports.service.ts; reports/reports.repository.ts; reports/reports.service.spec.ts; test/v1-compliance.int-spec.ts | Correct role, range, units, aggregate counts, empty data and employee report |

Backend module paths in this table are relative to backend/src; test/ paths are relative to backend. Supporting contracts: [API documentation](../api/README.md), [archiving](../api/archiving.md), [reports](../api/reports.md).

### 10.2 Non-functional traceability
| ID | Verification method | Acceptance condition |
|---|---|---|
| NFR-01 | Review guards, DTOs, auth tests, environment validation and secret handling | Invalid/unauthorized requests rejected; no sensitive data exposed |
| NFR-02 | Review Prisma schema/migrations, repository transactions and integration tests | Constraints hold; failed writes roll back; history preserved as specified |
| NFR-03 | Architecture and class diagram review against actual modules, policies and dependencies | Responsibilities separated; patterns and principles justified with code evidence |
| NFR-04 | FE-08 real API browser testing across roles and viewport sizes | Turkish core workflows usable; loading/empty/error/success states and accessibility checked |
| NFR-05 | Backend CI, unit/integration tests, frontend typecheck/lint/test/build, health endpoint | Integrated checks pass with recorded evidence; failures and limitations documented |
| NFR-06 | Review repository setup, API contracts, architecture, UML and demo documentation | Documents match accepted requirements and implemented behavior |

### 10.3 Baseline and release acceptance
- Baseline review: agreed scope, permissions, domain rules and traceability are documented; unresolved discrepancies remain visible.
- Release acceptance: FE-08 evidence is recorded and merged CI passed; final release approval, demo and academic review remain separate.
- Architecture and UML shall use this accepted baseline and the actual implementation, not hypothetical patterns or features.

## 11. Traceability to the Course Evaluation Rubric

| Evaluation criterion | Weight | Evidence planned |
|---|---:|---|
| Problem definition and requirements analysis | 5% | This document: problem, scope, actors, FRs, NFRs, constraints |
| Architecture selection and design patterns | 45% | Architecture decision record, component/module design, pattern rationale and code evidence |
| UML Class Diagram | 10% | Classes, attributes, methods, relationships, multiplicities |
| UML Use Case Diagram | 5% | Actors, use cases, system boundary, relationships |
| Software design principles | 15% | SOLID, DRY, KISS, YAGNI, low coupling, high cohesion with code examples |
| Application functionality and code quality | 5% | Build/test evidence, validation, modularity, error handling |
| Project report and documentation | 5% | Consistent report and maintained diagrams/design decisions |
| Presentation and defense | 10% | Demonstration and explanation of design decisions |

---

**Document status:** Requirements synchronized with merged FE-08. PR review remains pending.
