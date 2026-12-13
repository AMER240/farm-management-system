# OOP and SOLID evidence

The backend is a modular monolith. Each feature module follows the same layers:

`controller (HTTP + DTO validation) → service (use case) → domain (rules, no I/O) → repository (Prisma) → PostgreSQL`

Paths below are relative to `backend/src/`.

## OOP concepts

| Concept | Where | What it shows |
|---|---|---|
| Encapsulation | `animals/domain/animal.ts` (`Animal`) | Status and dates are private state; they change only through `changeStatus`, `assertCanReceiveRecords`, `assertValidRecordDate` |
| Abstraction | `reports/ports/*.source.ts` (`AnimalReportSource`, `ProductionReportSource`) | Reports see an interface, not tables |
| Inheritance | `production/domain/production-strategy.ts` | `MilkProductionStrategy` and `EggProductionStrategy` extend the abstract `BaseProductionStrategy` |
| Inheritance | `auth/login-throttler.guard.ts` | `LoginThrottlerGuard` extends the library `ThrottlerGuard` and overrides only the error it throws |
| Polymorphism | `tasks/domain/task-transition.strategy.ts` | `TaskTransitionPolicy.forRole(role)` returns a `WorkerTransitionStrategy` or `ManagerTransitionStrategy` behind one interface |
| Polymorphism | `production/domain/production-strategy.ts` | `ProductionStrategyRegistry` picks the strategy by `productType`; the service calls `validate` / `aggregate` without knowing the product |

## Design patterns

| Pattern | Where |
|---|---|
| Repository | `*/…repository.ts`: services never write SQL or call Prisma directly |
| Strategy | Task status transitions per role; production rules per product |
| Template Method | `BaseProductionStrategy.validate` fixes the order (unit, species, quantity); subclasses refine the quantity rule |
| Ports and adapters | `animals/animals.repository.ts` (`ANIMALS_REPOSITORY`, `HEALTH_RECORDS_REPOSITORY` tokens → `Prisma…Repository` adapters); `reports/ports` → `PrismaAnimalReportSource`, `PrismaProductionReportSource` |
| Guard / chain of responsibility | `common/auth/jwt-auth.guard.ts` → `roles.guard.ts` (global), plus `LoginThrottlerGuard` on login |
| Data Mapper | `*/…mapper.ts`: Prisma rows → response DTOs (removes `passwordHash`, formats decimals and dates) |

## SOLID

| Principle | Evidence |
|---|---|
| **S**ingle responsibility | Domain policies hold one rule set each and are unit-tested without a database: `PlantingPolicy`, `StockPolicy`, `TaskAccessPolicy`, `ReportRange`, `ProductionPolicy`, `Animal` |
| **O**pen/closed | A new product (for example WOOL) is a new `ProductionStrategy` class registered in `ProductionStrategyRegistry`; `ProductionService` does not change. A new role is one entry in the transition strategy map |
| **L**iskov substitution | Every `ProductionStrategy` and `TaskTransitionStrategy` can replace another; `EmptyAnimalReportSource` and the Prisma source are interchangeable for `ReportsService`, and tests use in-memory fakes for repositories |
| **I**nterface segregation | `AnimalReportSource` exposes only `countByType` / `countByStatus`; `ProductionReportSource` only `totals` / `daily`. Reports do not depend on the full animals or production services |
| **D**ependency inversion | High-level services depend on injection tokens (`ANIMALS_REPOSITORY`, `ANIMAL_REPORT_SOURCE`, `PRODUCTION_REPORT_SOURCE`); Nest modules bind the concrete Prisma adapters (`animals.module.ts`, `production.module.ts`, `reports.module.ts`) |

## Where the rules are tested

- Unit tests next to the code (`*.spec.ts`): domain policies, strategies, services with mocked repositories.
- Integration tests (`backend/test/*.int-spec.ts`) against PostgreSQL: concurrency, database constraints,
  RBAC and the end-to-end workflows in `workflows.int-spec.ts`.
