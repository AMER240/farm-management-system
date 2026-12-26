# UML Class Diagrams

> Status: reviewed backend source baseline; owner review pending.
> Source: develop at [c378744](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/src), 2026-12-16.
> The crops, inventory and reports views also include the pattern classes added on 2026-12-26.
> Related: [System Analysis #27](https://github.com/AMER240/farm-management-system/pull/27), [Architecture #35](https://github.com/AMER240/farm-management-system/pull/35), [Database ERD #36](https://github.com/AMER240/farm-management-system/pull/36), [Use cases #37](https://github.com/AMER240/farm-management-system/pull/37). All referenced drafts are separate from this change.

## 1. Scope and diagram index

These are code-oriented UML class diagrams, not a conceptual redesign or database ERD. The overview emphasizes principal application classes; seven detail views show selected members, domain contracts and actual dependencies. Controllers are shown without member compartments in order to focus on behavior behind the API. DTOs, enum definitions, mappers, Nest module classes, helper functions, test doubles and most external framework classes are omitted unless essential. Type annotations, async wrappers, generics and long argument lists are selectively abbreviated; ellipses denote omitted arguments, not variadic declarations. Consult source for exact signatures. PlantUML source is the editable artifact; all eight views rendered locally to SVG. Use the seven detail views for reading method signatures.

| View | Source | Requirements | Principal evidence |
|---|---|---|---|
| Overview | [overview.puml](overview.puml) | FR-01–10 | Module/service dependencies |
| Livestock | [livestock.puml](livestock.puml) | FR-03/04 | Animal, repositories, health archival |
| Production | [production.puml](production.puml) | FR-05 | Strategy, Template Method, registry |
| Crops | [crops.puml](crops.puml) | FR-06/07 | PlantingPolicy, PlantingCycle (State), transaction coordination |
| Inventory | [inventory.puml](inventory.puml) | FR-08 | StockPolicy, movement repository, StockChangeSubject (Observer) |
| Tasks | [tasks.puml](tasks.puml) | FR-09 | Access policy and role strategies |
| Reports | [reports.puml](reports.puml) | FR-10 | ReportRange, source ports/adapters, Decorator, Factory Method |
| Auth and users | [auth-users.puml](auth-users.puml) | FR-01/02 | Guards, account services, Prisma lifecycle |

## 2. UML notation and relationship decisions

| Relationship | Notation in PlantUML | Concrete example |
|---|---|---|
| Generalization | `--|>` | EggProductionStrategy extends BaseProductionStrategy |
| Realization | `..|>` | PrismaAnimalsRepository implements AnimalsRepository |
| Navigable association | `-->` | AnimalsService holds injected repository reference |
| Dependency | `..>` | TasksService calls TaskAccessPolicy |
| Structural conformance | Labeled realization | Animal satisfies ProducingAnimal without explicit implements |

Visibility: + public, - private, # protected; static/abstract modifiers are shown where relevant. Read-only and getter annotations describe TypeScript members. Constructor-injected references are represented as associations; static helper calls as dependencies. Registry references to strategies are associations, not proof of exclusive ownership or lifetime control. No artificial aggregation or composition is assigned to services/repositories. Object multiplicity is omitted when not needed; database cardinalities are specified in the ERD instead.

## 3. Class responsibilities and code evidence

All source paths below are relative to backend/src.

| Class or contract | Responsibility | Source |
|---|---|---|
| Animal / AnimalProps / AnimalDetailsPatch | Encapsulate lifecycle and reconstitution state; describe permitted detail changes | animals/domain/animal.ts |
| AnimalsService | Animal use cases, parent locking, repository and domain coordination | animals/animals.service.ts |
| AnimalsRepository / PrismaAnimalsRepository | Persistence contract and Prisma adapter, animal lock and conditional update | animals/animals.repository.ts |
| HealthRecordsRepository / PrismaHealthRecordsRepository | Scoped health history and archive timestamp updates | animals/animals.repository.ts |
| HealthRecordsService | Read/create/correct/archive/restore animal health history | animals/health-records.service.ts |
| ProductionStrategy / BaseProductionStrategy | Shared validation contract and algorithm | production/domain/production-strategy.ts |
| MilkProductionStrategy / EggProductionStrategy | Fixed unit/species and quantity-specific rules | production/domain/production-strategy.ts |
| ProductionStrategyRegistry | Product-keyed strategy resolution | production/domain/production-strategy.registry.ts |
| ProducingAnimal / ProductionPolicy | Narrow animal behavior contract and production eligibility | production/domain/production-policy.ts |
| ProductionService / ProductionRepository | Production workflows, per-animal totals and persistence | production/production.service.ts; production/production.repository.ts |
| FieldsService / CropTypesService | Catalogue operations and archive/restore | crops/fields.service.ts; crops/crop-types.service.ts |
| PlantingsService | Planting and harvest workflows with shared transaction | crops/plantings.service.ts |
| FieldsRepository / CropTypesRepository / PlantingsRepository | Catalogue/cycle data access and locking | crops/*repository.ts |
| PlantingPolicy | Date constraints, active-field archive protection | crops/domain/planting-policy.ts |
| PlantingCycle / PlantingState and subclasses | Rules that depend on the planting status | crops/domain/planting-state.ts |
| StockChangeSubject / StockObserver / LowStockObserver | Reactions to stock movements after commit | inventory/domain/stock-observer.ts; inventory/domain/low-stock.observer.ts |
| ReportExporter / ReportWriter and subclasses | Report files, writer chosen by the format subclass | reports/export/report-exporter.ts; reports/export/report-writer.ts |
| ProductionReportSourceDecorator / SlowQueryLoggingProductionReportSource | Slow-query logging around the production source | reports/ports/production-report-source.decorator.ts |
| InventoryService / InventoryRepository | Stock use cases, atomic movement and balance | inventory/inventory.service.ts; inventory/inventory.repository.ts |
| StockPolicy / ArchivePolicy | Quantity/unit checks and archived-state restriction | inventory/domain/stock-policy.ts; common/archive/archive.ts |
| TasksService / TasksRepository | Assignment, comments, status changes and persistence | tasks/tasks.service.ts; tasks/tasks.repository.ts |
| TaskAccessPolicy | Ownership and overdue rules | tasks/domain/task-access.policy.ts |
| TaskTransitionStrategy / WorkerTransitionStrategy / ManagerTransitionStrategy / TaskTransitionPolicy | Role-dependent allowed transitions and strategy selection | tasks/domain/task-transition.strategy.ts |
| ReportsService / ReportsRepository | Compose reports and aggregate shared database data | reports/reports.service.ts; reports/reports.repository.ts |
| ReportRange | Validated inclusive report range and daily iteration | reports/domain/report-range.ts |
| AnimalReportSource / ProductionReportSource | Narrow reporting interfaces | reports/ports/animal-report.source.ts; reports/ports/production-report.source.ts |
| PrismaAnimalReportSource / PrismaProductionReportSource | Active report adapters | animals/animal-report.source.ts; production/production-report.source.ts |
| EmptyAnimalReportSource / EmptyProductionReportSource | Empty implementations present in source, not active production bindings | reports/ports/*.source.ts |
| AuthService / UsersService / UsersRepository | Authentication and user administration | auth/auth.service.ts; users/users.service.ts; users/users.repository.ts |
| JwtAuthGuard / RolesGuard / LoginThrottlerGuard | Authentication, role authorization and login throttling | common/auth/jwt-auth.guard.ts; common/auth/roles.guard.ts; auth/login-throttler.guard.ts |
| PrismaService | PrismaClient lifecycle integrated with NestJS | prisma/prisma.service.ts |

## 4. OOP evidence for academic defense

**Encapsulation.** Animal stores private props and has a private constructor. fromPersistence reconstitutes the domain object; changeStatus and updateDetails control mutations. updateDetails considers existing production records and earliest record date. This is not merely a DTO or generated Prisma row.

**Abstraction.** AnimalsRepository and HealthRecordsRepository are TypeScript interfaces with injected Prisma implementations. ProducingAnimal is a narrow structural contract. Report interfaces expose only required aggregation behavior.

**Inheritance.** MilkProductionStrategy and EggProductionStrategy extend BaseProductionStrategy. LoginThrottlerGuard extends ThrottlerGuard; PrismaService extends PrismaClient. The latter examples are framework integration rather than business-domain inheritance.

**Polymorphism.** ProductionService calls the chosen ProductionStrategy through its interface. TaskTransitionPolicy selects a worker or manager strategy. Report service uses injected source implementations. TypeScript structural typing explains Animal's conformance to ProducingAnimal even without an implements declaration.

**Separation of responsibilities.** Controllers handle HTTP, services coordinate use cases, policies enforce selected rules, repositories handle data access. Some services retain Prisma transaction references and auth queries Prisma directly; not every repository has an interface. The diagrams preserve these exceptions rather than portraying a fully framework-independent domain.

## 5. Synchronization with BE-10 and accepted requirements

- HealthRecordsService has archive/restore, not a physical delete operation. HealthRecordsRepository exposes setArchivedAt; legacy HTTP DELETE delegates to archival.
- FieldsService, CropTypesService and InventoryService have archive/restore operations. PlantingPolicy has assertFieldCanBeArchived; ArchivePolicy blocks relevant new operations.
- Animal uses terminal statuses; no Animal.restore method. ProductionService.remove is the accepted correction exception.
- ProductionService.summary is the real method name. Animal writes and health/production writes share parent locking.
- ReportsService.employeeTasks and ReportsRepository.tasksByEmployee represent the employee report; no separate report entity.
- Workers' task scope is enforced by TaskAccessPolicy; role transition rules by TaskTransitionPolicy.
- No fabricated Animal subclasses (Cow/Chicken/etc.), separate Role class hierarchy, generic repository base class or unsupported persistence entities.

## 6. Verification and limitations

Reviewed source declarations on the pinned develop commit, including the domain classes, application services, repositories and selected guards. Diagrams are selected implementation views, not exhaustive reverse-engineered signatures. They do not prove runtime object ownership, performance, correctness or full SOLID compliance. The overview is a navigation aid. Use the module views for presentation and recheck layout in the final export.

For full database fields and relationships, use the ERD. For actors and goals, use the use-case catalogue. For interactions, refer to sequence diagrams once prepared.

### FE-08 task implementation refinement

Both `TasksService.updateStatus` and `TasksService.addComment` call `TasksRepository.withLockedTask<T>(id, work)`. The callback receives the row selected with `FOR UPDATE` (or null) and a `Prisma.TransactionClient`. Both paths check access to the locked row. Only status changes consult `TaskTransitionPolicy`. The service passes the same client to `update(id, data, tx)` or `createComment(data, tx)`. Ordinary edits, including reassignment, use `update(id, data)` and contend for the same row. See SD-08a and SD-08b in PR #40.


FE-08 evidence: [QA report](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md) records 579 passing automated tests at feature commit `8606c8d`; [merged develop Backend CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487) passed. The documentation audit did not rerun application tests.
