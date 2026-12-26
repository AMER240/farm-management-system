# System Architecture

> Status: Reviewed implementation baseline, pending owner review; FE-08 merged.
> Reviewed source: develop at c378744bb3bcdbbb8d0fdd075223365a4447f95c (2026-12-16).
> Requirements: revised System Analysis, PR #27, updated draft; not yet merged.
> Scope: one farm per deployment; five-person team, eight-week delivery.

## 1. Architectural style and rationale

The system is a client–server web application with a **Modular Monolith backend and pragmatic Layered Architecture**. One NestJS application composes eight business modules; one PostgreSQL database supports relational integrity and local transactions. The Next.js frontend is a separate application, not another business microservice. Both use TypeScript. Prisma is the ORM, not an architectural style.

A modular monolith fits the bounded scope, team size and delivery time. Business capabilities can evolve in separate folders and providers without the network, service discovery, distributed consistency and deployment costs of microservices. Compared with an unstructured monolith, modules make responsibilities and ownership visible. The trade-off is shared-process deployment, shared schema coupling and limited independent scaling. No requirement currently justifies microservices, event sourcing, a message broker, or independent databases.

See [design decisions](design-decisions.md) for alternatives and consequences.

## 2. System context and runtime containers

```mermaid
flowchart TB
    U["Farm users: ADMIN / MANAGER / WORKER"]
    FE["Browser UI — Next.js / React"]
    API["NestJS REST API — Express"]
    DB[("PostgreSQL — single farm")]
    U --> FE
    FE <-->|"HTTP JSON / Bearer JWT"| API
    API <-->|"Prisma / SQL"| DB
```

The UI handles presentation and interaction. The API is authoritative for permissions, validation, business behavior and persistence. Browser role checks are not security controls. The relational database is private to the backend. There is no multi-farm switch or public registration.

## 3. Backend module view

| Module | Responsibility | Requirement | Main source |
|---|---|---|---|
| AuthModule | Login, credentials, current profile, login rate limit | FR-01 | auth/auth.module.ts |
| UsersModule | Accounts, roles, active users, restricted assignee lookup | FR-02 | users/users.module.ts |
| AnimalsModule | Animals, health records, lifecycle and historical access | FR-03/04 | animals/animals.module.ts |
| ProductionModule | Milk/egg validation, records, per-animal summaries | FR-05 | production/production.module.ts |
| CropsModule | Fields, crop types, planting and harvest | FR-06/07 | crops/crops.module.ts |
| InventoryModule | Items, archive/restore, movements, low-stock alerts | FR-08 | inventory/inventory.module.ts |
| TasksModule | Assignment, ownership, transitions, comments | FR-09 | tasks/tasks.module.ts |
| ReportsModule | Dashboard, date-filtered production/harvest, employee counts | FR-10 | reports/reports.module.ts |

All backend source paths are relative to backend/src. AppModule imports these eight modules plus global ConfigModule, PrismaModule and AuthGuardsModule; HealthController is registered directly in AppModule. Health records belong to AnimalsModule, not a separate business module. The health endpoint is a service liveness check, distinct from animal health.

```mermaid
flowchart TB
    APP[AppModule]
    APP --> AU[AuthModule]
    APP --> US[UsersModule]
    APP --> AN[AnimalsModule]
    APP --> PR[ProductionModule]
    APP --> CR[CropsModule]
    APP --> IN[InventoryModule]
    APP --> TA[TasksModule]
    APP --> RE[ReportsModule]
    APP --> SH["Global Config / Prisma / Auth guards"]
    PR -->|"imports; AnimalsService"| AN
    RE -->|"imports; animal report adapter"| AN
    RE -->|"imports; production report token"| PR
```

Arrows in this diagram are Nest module imports, not all TypeScript imports or SQL dependencies. Shared infrastructure is available globally. AuthService accesses user storage directly through Prisma and imports user DTO/mapping code; it does not import UsersModule. ReportsService also imports the active planting status constant from crops/domain/planting-policy.ts. Production and animal report adapters import report port types. These source-level dependencies do not introduce a circular Nest module import in the reviewed declarations.

### Cross-module collaboration

- ProductionService uses AnimalsService.withLockedAnimal to validate parent state and dates and share the animal transaction. AnimalsModule exports AnimalsService and its repository token and report adapter.
- ReportsModule imports AnimalsModule and ProductionModule. It binds ANIMAL_REPORT_SOURCE with useExisting: PrismaAnimalReportSource; ProductionModule provides/exports PRODUCTION_REPORT_SOURCE using PrismaProductionReportSource. ReportsService depends on the narrow AnimalReportSource and ProductionReportSource interfaces.
- ReportsRepository directly aggregates fields, plantings, harvests, inventory, tasks and users from the shared database. These are deliberate read-side dependencies, not fully isolated module-owned databases or ports for every feature.
- AnimalsRepository checks production existence and earliest health/production dates. This cross-table consistency requirement and shared Prisma schema are real coupling.
- InventoryModule exports InventoryRepository; TasksModule and CropsModule declare their own providers. Do not infer imports between modules solely from foreign keys.

## 4. Internal layers and dependency direction

```mermaid
flowchart TB
    HTTP["HTTP request / guards / validation"]
    C["Controller + request/response DTOs"]
    S["Application service"]
    D["Domain entity / policies / strategies"]
    R["Repository (interface + adapter where useful)"]
    P["PrismaService"]
    DB[("PostgreSQL")]
    M["Response mapper"]
    HTTP --> C --> S
    S --> D
    S --> R --> P --> DB
    S --> M
    M -.-> C
    S -. "some direct transaction coordination" .-> P
```

This is a responsibility diagram, not a mandatory linear call chain: domain logic does not call repositories as a rule. Services coordinate both. DTOs are API contracts, not the database models.

| Layer | Actual responsibilities and examples |
|---|---|
| HTTP/presentation | Controllers define routes, role metadata, UUID parsing, Swagger and delegate to services. Global ValidationPipe handles DTO shape. |
| Application | AnimalsService, ProductionService, InventoryService, TasksService and ReportsService coordinate use cases, policies, persistence and response mapping. |
| Domain | Animal protects lifecycle and dates; PlantingPolicy, StockPolicy, TaskAccessPolicy, TaskTransitionPolicy and ProductionPolicy express specific invariants. Production strategies validate product-specific behavior. |
| Persistence | Repository classes perform Prisma queries; animal/health repositories use injected interfaces and concrete Prisma adapters. Most other repositories are concrete injected classes. |
| Mapping | animals.mapper.ts, inventory.mapper.ts and other mappers shape DTOs, decimal strings and safe user profiles. |

Exceptions are explicit: AuthService and JwtAuthGuard access PrismaService directly; InventoryService and PlantingsService coordinate Prisma transactions directly. Domain code imports some Prisma enums/Decimal types and Nest exceptions. The design is therefore pragmatic layered architecture with selected ports/adapters, not strict Clean Architecture, pure DDD or a fully hexagonal system. Domain independence and DIP are partial, not absolute.

### Actual folder example

```text
backend/src/animals/
  animals.module.ts
  animals.controller.ts
  animals.service.ts
  animals.repository.ts
  animals.mapper.ts
  animal-report.source.ts
  health-records.controller.ts
  health-records.service.ts
  domain/animal.ts
  dto/
```

Use actual responsibilities to decide where layers are necessary; do not add empty interfaces or classes merely to satisfy a diagram.

## 5. Dependency injection and patterns

NestJS creates and wires providers through constructors and module metadata. Examples:
- AnimalsService injects ANIMALS_REPOSITORY; AnimalsModule binds PrismaAnimalsRepository with useClass. Health records have a corresponding token and adapter.
- ReportsService injects the two report source tokens; narrow contracts reduce dependence on animal/production internals.
- ProductionModule uses a factory provider to instantiate ProductionStrategyRegistry; ProductionService receives the registry, AnimalsService and ProductionRepository.
- Global PrismaModule exports PrismaService. AuthGuardsModule registers JWT configuration and two APP_GUARD providers.

| Pattern / technique | Concrete evidence | Why it helps |
|---|---|---|
| Repository | animals/animals.repository.ts; inventory/inventory.repository.ts | Query ownership and test seams |
| Strategy | production/domain/production-strategy.ts; tasks/domain/task-transition.strategy.ts | Product rules and role transitions vary independently |
| Template Method | BaseProductionStrategy.validate; egg-specific quantity hook | Shared validation order, specialized quantity check |
| Factory Method | reports/export/report-exporter.ts | One export procedure, writer chosen by the format subclass |
| State | crops/domain/planting-state.ts | Each planting status owns its rules and next state |
| Observer | inventory/domain/stock-observer.ts | Reactions to stock changes stay out of the stock transaction |
| Decorator (GoF) | reports/ports/production-report-source.decorator.ts | Slow-query logging without changing the source or its client |
| Ports and adapters | reports/ports; animal-report.source.ts; production-report.source.ts | Narrow report contracts |
| Data Mapper | module mapper files | Separate API representations from persistence rows |
| DI | module metadata and constructor injection | Central composition and replaceable implementations |

DI is a technique, not itself a GoF pattern. A Nest factory provider alone does not establish GoF Factory Method, and a TypeScript `@decorator` is not the GoF Decorator. Detailed pattern UML and SOLID analysis belong to the later design-pattern deliverable. Existing [oop-solid.md](oop-solid.md) is useful but its universal repository/independence claims must be qualified as above.

## 6. Frontend architecture

Next.js App Router and React with TypeScript and Tailwind provide the Turkish browser interface. Verified source structure:

| Path (frontend/src) | Role |
|---|---|
| app/layout.tsx | Root HTML language, SessionProvider, ToastProvider |
| app/(app)/layout.tsx | AuthGate for protected pages |
| app/(app)/ | Feature routes and detail pages |
| components/layout/ | AppShell, role-aware navigation, authentication gate |
| components/ui/ | Shared UI primitives |
| components/<feature>/ | Feature views, forms and workflows |
| lib/api/client.ts | Generic typed fetch client, bearer token, query strings, API errors |
| lib/api/use-api-query.ts | GET loading/error/refetch and aborted-request handling |
| lib/auth/session.tsx | React context, login/logout/current user |
| lib/navigation.ts | Menu and role-aware route checks |
| types/ | TypeScript API shapes |
| mocks/ | Development/test mock handlers |

SessionProvider and API client keep tokens in browser memory, not persistent storage; reload requires login. A 401 for the active token clears the session. AuthGate redirects signed-out users to login and workers away from manager-only dashboard/report pages. Backend remains the authorization boundary.

The API client reads NEXT_PUBLIC_API_URL, sends JSON and bearer credentials, normalizes failures into ApiError, and uses development mocks only when enabled outside production. TypeScript generics describe expected response shapes; they do not provide runtime schema validation. FE-08 reports real API compatibility checks; TypeScript types alone remain insufficient.

## 7. Request/data flow example: stock movement (FR-08)

```mermaid
sequenceDiagram
    participant UI as Inventory UI
    participant API as API client / HTTP
    participant G as JWT + Roles guards
    participant C as InventoryController
    participant S as InventoryService
    participant R as InventoryRepository
    participant DB as PostgreSQL
    UI->>API: POST /inventory/movements
    API->>G: Bearer JWT + body
    G->>DB: Verify current active account and role
    G->>C: Authorized request (DTO validation before handler)
    C->>S: createMovement(dto, user)
    Note over S,DB: One Prisma transaction
    S->>R: lockItem(tx, id)
    R->>DB: Lock inventory row
    S->>S: ArchivePolicy + StockPolicy checks
    S->>R: applyToBalance(tx, ...)
    R->>DB: Conditional balance update
    alt valid movement
        S->>R: createMovement(tx, ...)
        R->>DB: Insert immutable ledger entry
        DB-->>S: Transaction commits
        S-->>C: Mapped response
        C-->>UI: 201 JSON via HTTP
    else conflict or write failure
        Note over S,DB: Transaction rolls back
        S-->>UI: Error response via HTTP
    end
```

The example abstracts transport return steps. The API validates DTOs before handler invocation. The frontend must refetch/reflect server-confirmed state after success. This is a representative architecture flow; formal sequence diagrams will be refined separately.

## 8. Persistence and consistency

One Prisma schema and SQL migrations define the relational model. PostgreSQL enforces foreign keys, uniqueness, positive quantity/area constraints, valid product/unit and whole-egg rules, nonnegative stock and a partial unique index on active plantings. Some constraints exist in migration SQL rather than schema.prisma.

| Invariant | Mechanism |
|---|---|
| One active planting per field | PlantingsService checks for an active cycle under a field lock. A partial unique index enforces the limit. |
| Historical relations | Restrictive foreign keys and archive state; no physical deletion of core records |
| Stock movement and balance | One transaction, locked item, conditional decrement, immutable ledger |
| Animal lifecycle and record dates | Animal row locked FOR UPDATE and application policy |
| Archive versus new operations | Locks and archive checks for relevant resources |
| Task transition consistency | Role strategy, task row lock and ownership check inside transaction |
| Last active administrator | UsersRepository locks the User table in SHARE ROW EXCLUSIVE mode before checking the active-admin count and updating the account |

Archive/restore in BE-10 uses archivedAt for HealthRecord, Field, CropType and InventoryItem; animal archiving instead uses terminal SOLD/DECEASED status. Production corrections may delete a record as agreed in D-02. Harvests and production do not create stock movements automatically.

Reports use database aggregation (groupBy, aggregate and parameterized SQL) rather than loading all records. Employee task counts use a LEFT JOIN with filtered aggregates. Dashboard queries execute in parallel; this is not a promise of a globally consistent snapshot across every indicator.

## 9. Security and cross-cutting concerns

main.ts composes NestExpressApplication and calls app.setup.ts. configureApp sets Helmet headers, configured trust proxy and CORS allow-list, /api/v1 prefix (excluding health), whitelist/forbidNonWhitelisted/transform validation and shutdown hooks. Swagger is available at /docs and /docs-json. /health returns a basic status, not a complete dependency readiness probe.

JwtAuthGuard verifies JWT and fetches current active user and role; RolesGuard enforces controller/handler metadata. AuthController login is public and rate-limited by LoginThrottlerGuard. AuthService hashes/verifies credentials and supports legacy password upgrade; current passwords use Argon2id according to backend implementation documentation. TaskAccessPolicy restricts worker task access by ownership. DTO validation, domain checks and database constraints complement each other.

The API validates settings such as `JWT_SECRET`, `DATABASE_URL` and `TRUST_PROXY` at startup. The seed script separately requires `SEED_DEMO_PASSWORD`. Production TLS, proxy setup, backup and operational hardening are deployment concerns, not verified deployed infrastructure.

## 10. Deployment and verification view

```mermaid
flowchart LR
    B["User browser"]
    F["Next.js app — local port 3001"]
    N["NestJS app — local port 3000"]
    D[("PostgreSQL 18 — Compose")]
    B --> F
    B <-->|"API requests / CORS"| N
    N --> D
```

Local development uses separate Node.js applications and a PostgreSQL Compose service with persistent volume, localhost binding and health check. Compose currently provisions the database only; it is not a complete containerized production deployment. Backend uses DATABASE_URL, JWT_SECRET, PORT and CORS_ORIGIN; frontend uses NEXT_PUBLIC_API_URL. Seed accounts and data support demonstration. See backend/README.md and frontend/README.md for commands. FE-08 updated the root and frontend guides.

Backend CI (.github/workflows/backend-ci.yml) configures PostgreSQL, dependency installation, Prisma validation/generation, lint/build, unit tests, migrations, repeated seed checks, API smoke and integration tests. FE-08 was merged in PR #42 and issue #17 closed. The QA report records 260 backend unit, 124 PostgreSQL integration and 195 frontend tests passing (579 total) at feature head 8606c8d; Backend CI passed on both that head and merged develop c378744 (run 49860211487). Real API and Chromium checks were reported; not every CRUD path was exercised in the browser, and cross-browser, physical-device, comprehensive accessibility and load testing were not performed. No tests were rerun during this documentation update. No dedicated frontend CI workflow or production hosting is claimed.

## 11. Architecture quality assessment and limits

| Attribute | Supporting design | Limitation / next check |
|---|---|---|
| Maintainability | Feature modules, DTOs, policies, mappers | Shared schema and some concrete dependencies |
| Security | Global guards, role policies, validation, rate limit | Role/browser checks reported; deployment and comprehensive accessibility pending |
| Integrity | Constraints, transactions, locks, archive lifecycle | Task row lock and combined inventory filters fixed and regression-tested in FE-08 |
| Testability | Injected providers, focused policies, unit/integration suites | Not every module depends on interfaces; integrated QA evidence available |
| Performance | Aggregation, pagination, parallel report queries | No load benchmark or throughput guarantee |
| Usability | Shared UI, Turkish labels, role-aware navigation | Real API and simulated mobile checks reported; broader accessibility review remains |
| Simplicity | One backend, one relational store | Shared deployment and database failure domain |

The production build rewrites `/ui-kit` before page rendering to return HTTP 404. Planting details require an explicitly active field before offering harvest creation. A failed field request leaves history accessible with a retry action.

FE-08 resolves combined archive/lowStock filtering and task reassignment races. TasksRepository.withLockedTask opens a transaction and selects the task FOR UPDATE; TasksService checks access against the locked row before either write. Only status changes also require a valid transition. The row lock serializes these writes with reassignment. The scope does not require distributed architecture, CQRS, event sourcing or universal abstraction.

## 12. Traceability and follow-up

- FR-01/02: Auth, Users and global guards.
- FR-03/04/05: Animals, health and Production.
- FR-06/07: Crops; FR-08: Inventory; FR-09: Tasks; FR-10: Reports.
- NFR-01/02: Sections 8–9; NFR-03: Sections 3–5 and 11; NFR-04: Section 6; NFR-05/06: Sections 10–12.

Evidence: [pinned backend source](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/src), [pinned frontend source](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/frontend/src), [schema](../../backend/prisma/schema.prisma), [API contracts](../api/README.md), [revised requirements PR #27](https://github.com/AMER240/farm-management-system/pull/27).

Companion ERD, UML and pattern drafts are prepared; keep them aligned with this baseline.

**Conclusion:** Modular Monolith + pragmatic Layered Architecture + NestJS DI is supported by merged code. The backend architecture is established; FE-08 has been merged; academic review and final release remain pending.


Evidence: [FE-08 QA report](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md); [merged develop CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487).
