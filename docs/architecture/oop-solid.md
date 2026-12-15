# OOP and SOLID — Evidence-based design assessment

> Reviewed implementation: develop b48ba638b041b71eb27b6f9ecc021cc55b4153d3 (2026-12-15).
> Status: pending owner review. Static source assessment, not a certification or fresh test run.
> See [design patterns](../design-patterns/patterns.md) and [class diagrams PR #38](https://github.com/AMER240/farm-management-system/pull/38).

## 1. Object-oriented programming

| Concept | Concrete evidence | Qualification |
|---|---|---|
| Encapsulation | Animal has private props and constructor; changeStatus and updateDetails enforce lifecycle rules | fromPersistence/toSnapshot shallow-copy state; Date references remain mutable. Do not claim deep immutability. |
| Abstraction | AnimalsRepository, HealthRecordsRepository, ProductionStrategy, ProducingAnimal and reporting ports | Interfaces express contracts; not every concrete dependency is abstracted. |
| Inheritance | MilkProductionStrategy and EggProductionStrategy extend BaseProductionStrategy | Framework inheritance also exists (PrismaService, LoginThrottlerGuard), but is not domain modeling. |
| Polymorphism | ProductionService invokes selected strategy; TaskTransitionPolicy selects role strategy; ReportsService consumes report interfaces | Different implementations honor a common contract; they intentionally return different domain behavior. |
| Object composition | Constructor-injected collaborators, registry of strategies | Composition as a design technique does not imply UML composition/lifetime ownership. |

Animal is a domain class, not a generated Prisma row. Other business records need not be rich domain classes merely to demonstrate OOP. Static policies are appropriate for focused stateless rules.

## 2. SOLID

### SRP — Single Responsibility Principle

**Assessment: supported, with boundaries to monitor.** Controllers delegate HTTP use cases; services coordinate domain/persistence; PlantingPolicy, StockPolicy, TaskAccessPolicy and ReportRange isolate specific rule sets. Mapper functions own response shaping. ReportsService has several related aggregation workflows, and AnimalsService owns lifecycle orchestration; method count alone does not establish a violation. AuthService combines credential verification, legacy password upgrade, token issuance and direct persistence. These are related authentication responsibilities but a useful seam if complexity increases.

Evidence: backend/src/crops/domain/planting-policy.ts, inventory/domain/stock-policy.ts, tasks/domain/task-access.policy.ts, reports/domain/report-range.ts, auth/auth.service.ts.

### OCP — Open/Closed Principle

**Assessment: demonstrated locally.** Product behavior can be extended through ProductionStrategy implementations, without adding product-specific branches to ProductionService's validation calls. Task transitions vary behind TaskTransitionStrategy. Registry and role map still need registration; a new product also requires schema enums, database checks, API types, UI and tests. A new role changes authorization and role definitions. Therefore local algorithm extension is supported, not system-wide closure to modification.

Evidence: production/domain/production-strategy.ts, production-strategy.registry.ts, production/production.service.ts, tasks/domain/task-transition.strategy.ts.

### LSP — Liskov Substitution Principle

**Assessment: evidence of contract-compatible substitution, not a proof.** ProductionStrategy explicitly permits product-specific species/unit/quantity validation. Milk and eggs honor that contract; rejecting fractional eggs is not itself a strengthened precondition outside the declared product-specific behavior. The base class shares validation and aggregation semantics. TaskTransitionStrategy implementations return allowed targets without implying identical transitions. Empty report sources and mocked implementations permit testing clients against the interfaces, but empty results are not equivalent to real database results. Future implementations must preserve documented semantics.

Evidence: production/domain/production-strategy.spec.ts (polymorphic use, units, aggregation and registry coverage), tasks/tasks.service.spec.ts, reports/reports.service.spec.ts.

### ISP — Interface Segregation Principle

**Assessment: strong examples at reporting boundaries.** AnimalReportSource exposes countByType/countByStatus; ProductionReportSource exposes totals/daily. Reports does not require full CRUD service contracts for these operations. ProducingAnimal exposes a focused subset of animal behavior, although ProductionPolicy itself needs only canReceiveRecords; the other members support production-side animal use. Repository contracts include use-case-specific operations rather than a single universal repository interface. Do not split contracts gratuitously.

Evidence: reports/ports/animal-report.source.ts, reports/ports/production-report.source.ts, production/domain/production-policy.ts, animals/animals.repository.ts.

### DIP — Dependency Inversion Principle

**Assessment: partial, explicitly qualified.** AnimalsService and HealthRecordsService depend on repository interfaces with Nest tokens; ReportsService depends on narrow source ports; production policy accepts a structural contract. Other services inject concrete repositories; InventoryService and crop services depend on PrismaService for transactions. AuthService and JwtAuthGuard query Prisma directly. Some domain classes use Prisma enum/Decimal types and Nest exceptions; repository contracts expose selected persistence types. DI alone does not establish DIP. The architecture is pragmatic, not strict Clean Architecture.

Evidence: animals/animals.module.ts, animals/animals.service.ts, animals/health-records.service.ts, reports/reports.module.ts, reports/reports.service.ts, inventory/inventory.service.ts, crops/plantings.service.ts, common/auth/jwt-auth.guard.ts.

## 3. Additional design principles

| Principle | Strength | Limitation / trade-off |
|---|---|---|
| DRY | BaseProductionStrategy centralizes common validation; date/decimal/pagination/error helpers and archivedWhere/toArchiveState are reused | Overdue criteria appear in task policy, task filters and report SQL; stock low-state criteria appear in several paths. SQL predicates and domain checks can legitimately repeat for integrity/performance but need consistency tests. |
| KISS | Single NestJS backend, one relational database, concrete repositories where sufficient | Strategy/ports add indirection; retain them only where variation or testing justifies it. |
| YAGNI | No multi-tenancy, generic rules engine, event broker or unsupported product types | Avoid speculative abstractions and pattern additions before requirements justify them. |
| Low Coupling | DI tokens, narrow report ports and exported providers | Shared schema, direct Prisma access, AnimalsService dependency from production, reports cross-table reads and shared enum imports. |
| High Cohesion | Domain-specific feature modules and focused lifecycle/quantity/transition policies | Monitor expanding orchestration services; related operations need not be split solely to reduce file size. |

## 4. Practical improvement and verification backlog

These are review findings and recommendations, not application changes or newly created issues.

| Priority | Finding | Recommendation |
|---|---|---|
| FE-08 verification | Inventory list lowStock filter extracts only the quantity predicate; when archived rows are included this may disagree with response mapper and alert semantics | Test combined archived/lowStock filters; coordinate a narrowly scoped fix if reproduced |
| FE-08/backend verification | Task ownership checked before a conditional status write; concurrent reassignment may race with worker mutation | Add a concurrency scenario; consider conditioning write on assignee or a transaction if reproduced |
| Maintainability | Overdue criteria repeated across task policy, filters and report aggregates | Retain database-efficient predicates, add parity tests rather than force one in-memory implementation |
| Maintainability | Animal snapshots and Date getters expose mutable Date references | Consider defensive copies if caller mutation becomes a concrete concern; no current exploitation asserted |
| Deferred | Concrete repositories and Prisma-specific types in domain/application boundaries | Extract additional ports only when testing or change requirements justify cost |
| Deferred | Reports share schema and independent aggregate queries | Document snapshot limitations; avoid a reporting database unless requirements justify it |

Do not introduce late architectural refactors solely to make the SOLID table look better. FE-08 acceptance and confirmed correctness issues take priority. Existing verification items are also tracked in revised System Analysis PR #27.

## 5. Test evidence and presentation

- Production strategy unit tests: units, species, integer eggs, decimal aggregation, lookup and polymorphism.
- Task service tests: role transitions, ownership, comments and conditional status conflicts.
- Report service tests: empty/fake sources, grouping and employee task totals.
- Animal domain/repository and crop/inventory service tests: business rules and archive/transaction behavior.
- Backend integration suites in backend/test and backend-ci.yml provide intended database-backed verification; no fresh results are claimed here.

For defense, show a real source excerpt, describe which change is isolated, and state the limitation. Do not claim every class meets every principle or that a high cohesion/low coupling metric was measured. Keep this document aligned with accepted requirements and actual merged code.

Source: [reviewed backend](https://github.com/AMER240/farm-management-system/tree/b48ba638b041b71eb27b6f9ecc021cc55b4153d3/backend/src).
