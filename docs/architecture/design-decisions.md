# Architectural Design Decisions

> Status: Proposed acceptance of implemented architecture. These records explain the reviewed code; they are not claims of historical team deliberation.
> Evidence baseline: develop c378744bb3bcdbbb8d0fdd075223365a4447f95c (2026-12-16).
> Requirements reference: PR #27 (revised baseline, pending review).
> Companion: [System Architecture](system-architecture.md).

## ADR-01 — Modular monolith over microservices

**Context:** Single-farm application, five students, eight weeks, related livestock/crop/inventory/task data and no independently scalable service requirement.

**Decision reflected in code:** One NestJS application composed of business modules, one PostgreSQL database, separate Next.js frontend.

**Alternatives:** Unstructured monolith (simpler initial setup, weaker boundaries); microservices (independent deployment, distributed complexity).

**Consequences:** Local transactions and simple deployment; modules share process/schema and cannot scale independently. Reconsider only if measured operational needs justify it.

**Evidence:** backend/src/app.module.ts; module declarations; backend/prisma/schema.prisma. Supports NFR-02/03/05.

## ADR-02 — Pragmatic layers and selective ports

**Context:** Maintainability, testability and meaningful OOP without boilerplate.

**Decision reflected in code:** Controllers delegate to services; domain classes/policies and repositories separate significant rules and persistence. Use DI with interface tokens where useful (Animals/Health, report sources), concrete repositories elsewhere.

**Alternatives:** Controller-centric CRUD (less code initially, poor separation); strict Clean Architecture with framework-independent domain and ports everywhere (stronger isolation, greater conversion/maintenance cost).

**Consequences:** Focused business rules and test seams; some services use Prisma directly for transactions, auth uses direct persistence, domain uses Nest exceptions and Prisma types. Not strict dependency inversion across all code.

**Evidence:** backend/src/animals/animals.module.ts, animals.service.ts, animals.repository.ts; inventory/inventory.service.ts; common/auth/jwt-auth.guard.ts. Supports NFR-03/05.

## ADR-03 — REST/JSON and server-enforced RBAC

**Context:** Three roles, protected operational data and one browser client.

**Decision reflected in code:** Versioned REST API, DTO validation, bearer JWT, global authentication/role guards, ownership checks. Client route guards improve usability; current DB role/active state is checked on protected requests.

**Alternatives:** GraphQL (flexible queries, unnecessary schema/resolver cost here); cookie-backed server sessions (different session/CSRF trade-offs); client-only authorization (unacceptable).

**Consequences:** Clear API contracts and Swagger; token in browser memory requires login after reload; DB lookup per protected request costs a query but applies role/deactivation changes promptly. TLS and safe secret configuration remain deployment responsibilities.

**Evidence:** backend/src/app.setup.ts, common/auth/auth-guards.module.ts, jwt-auth.guard.ts, roles.guard.ts, tasks/domain/task-access.policy.ts; frontend/src/lib/api/client.ts and lib/auth/session.tsx. Supports FR-01/02/09 and NFR-01.

## ADR-04 — Relational persistence and transactional consistency

**Context:** Foreign-key relationships, concurrent stock/planting writes, task reassignment and historical records.

**Decision reflected in code:** PostgreSQL plus Prisma, schema migrations, database constraints, transactions and targeted row locks. Store quantities as decimals; expose units explicitly.

**Alternatives:** Document database (less natural relational invariants); in-memory or file persistence (insufficient durability/concurrency); application-only validation (race-prone).

**Consequences:** Strong consistency for local transactional workflows; PostgreSQL-specific indexes/locks and SQL migrations require care. ORM does not remove need for database-level rules. No automatic stock addition from harvest/production.

**Evidence:** backend/prisma/schema.prisma and migrations; inventory/inventory.service.ts, inventory.repository.ts; crops/plantings.service.ts; animals/animals.repository.ts. Supports FR-03–08 and NFR-02.

## ADR-05 — Explicit lifecycle rather than generic deletion

**Context:** Preserve operational history while preventing new use of inactive records.

**Decision accepted in requirements:** Animals use terminal SOLD/DECEASED; BE-10 health records, fields, crop types and inventory items use reversible archivedAt; user accounts use activation. Production records may be deleted for authorized correction. Stock movements are immutable; corrections use opposite movements.

**Alternatives:** Physical deletion of core records (history loss); generic archive/restore for every model (ignores different business semantics).

**Consequences:** Historical relationships remain accessible; lists/alerts and new operations must respect archival state. Unique catalogue names remain reserved. UI filters and actions were implemented in merged FE-08.

**Evidence:** backend/prisma/schema.prisma; animals/domain/animal.ts; common/archive/archive.ts; docs/api/archiving.md; PR #32; requirements D-01/D-02. Supports FR-02–08 and NFR-02.

## ADR-06 — Domain strategies where behavior varies

**Context:** Product-specific unit/species/quantity rules and role-specific task status transitions.

**Decision reflected in code:** ProductionStrategy with MilkProductionStrategy, EggProductionStrategy and shared BaseProductionStrategy; registry selection by product. TaskTransitionStrategy with worker and manager variants selected by policy.

**Alternatives:** Conditional branches in services (reasonable for very small rules but spreads variant behavior); generic workflow/rules engine (overengineered for V1).

**Consequences:** Variant rules have focused tests and shared contracts. New products/roles still require enum/schema, registry, authorization and potentially UI changes; do not claim zero changes across the system.

**Evidence:** backend/src/production/domain/production-strategy.ts and production-strategy.registry.ts; tasks/domain/task-transition.strategy.ts. Supports FR-05/09, NFR-03/05.

## ADR-07 — Read-side aggregation in the same database

**Context:** Dashboard and reports summarize several modules without requiring an analytics platform.

**Decision reflected in code:** ReportsService uses narrow animal/production report ports plus ReportsRepository for direct shared-schema aggregation. SQL/Prisma aggregation and parallel independent queries; employee task report uses one filtered aggregate join.

**Alternatives:** Load every row into application memory (inefficient); separate reporting database/event-driven CQRS (unneeded operational and consistency cost).

**Consequences:** Simple current-state and date-range reporting with database-side work; cross-schema read coupling remains; independent summary queries are not guaranteed one atomic snapshot. No measured performance SLA.

**Evidence:** backend/src/reports/reports.module.ts, reports.service.ts, reports.repository.ts, reports/ports/; docs/api/reports.md. Supports FR-10 and NFR-03.

## ADR-08 — Separate frontend and reusable API/session layer

**Context:** Turkish responsive web UI, two frontend developers, backend developed in parallel.

**Decision reflected in code:** Next.js App Router, feature components, shared UI, typed API client and React session context. Development-only mock transport supports parallel work; production calls real API.

**Alternatives:** Server-rendered templates in NestJS (simpler single app, less aligned with selected frontend); separate micro-frontends (unnecessary coordination).

**Consequences:** Shared UI and API error handling; duplicated client/server type definitions need integration checks. Mock success does not prove actual API compatibility. FE-08 reports seeded real API and Chromium verification; limitations remain documented.

**Evidence:** frontend/src/app/layout.tsx, app/(app)/layout.tsx, lib/api/client.ts, lib/api/use-api-query.ts, lib/auth/session.tsx. Supports NFR-04/05.

### FE-08 implementation refinement

Status updates and comment inserts use `TasksRepository.withLockedTask` to read the current row with `SELECT FOR UPDATE` and check ownership before writing in the same transaction. Only status changes apply a transition policy. Reassignment uses an ordinary update that must acquire a conflicting row lock. Low-stock lists and alerts share the active-only predicate. These refinements implement ADR-04 and ADR-05.

## Review status

Decisions above describe and justify existing implementation, pending academic/owner review. No source changes, deployment changes or new functional scope are authorized by this document. Known limitations and verification items are listed in System Architecture and System Analysis. Revisit decisions only when verified requirements, implementation or evidence change.


Evidence: [FE-08 QA report](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md); [merged develop CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487).
