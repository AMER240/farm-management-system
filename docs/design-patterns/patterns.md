# Design Patterns — Implementation Evidence

> Status: reviewed source baseline; pending owner review.
> Source: develop at c378744bb3bcdbbb8d0fdd075223365a4447f95c, 2026-12-16.
> Sections 8–12 describe code added after that baseline, on 2026-12-26.
> Companion: [OOP and SOLID assessment](../architecture/oop-solid.md).
> Related drafts: [Architecture #35](https://github.com/AMER240/farm-management-system/pull/35), [Class diagrams #38](https://github.com/AMER240/farm-management-system/pull/38).

## 1. Classification and scope

| Pattern / technique | Classification | Implementation |
|---|---|---|
| Strategy | GoF behavioral | Production rules; task transitions (two applications) |
| Template Method | GoF behavioral | BaseProductionStrategy.validate |
| Factory Method | GoF creational | ReportExporter.createWriter |
| Decorator | GoF structural | SlowQueryLoggingProductionReportSource |
| State | GoF behavioral | PlantingCycle and its PlantingState classes |
| Observer | GoF behavioral | StockChangeSubject, LowStockObserver |
| Repository | Enterprise/data access | Animals/health ports and Prisma adapters; concrete repositories elsewhere |
| Ports and adapters | Architectural technique | Animal/health persistence and report-source boundaries |
| DTO mapping | Data transformation | Mapper functions, not a full ORM-independent GoF pattern |
| Guard chain | Framework-level, chain-like behavior | Global JWT and role guards; login throttler |
| TypeScript decorators | Language/framework feature | `@Auth`, `@ConflictOnUnique` and others; not the GoF Decorator |
| Dependency Injection | Composition mechanism | NestJS constructor injection, tokens and providers |

Strategy, Template Method, Factory Method, Decorator, State and Observer are claimed here as clearly implemented GoF patterns. Registry lookup, domain policies, soft deletion, transactions and DI are useful techniques but not automatically distinct GoF patterns.

## 2. Strategy — production (FR-05)

**Problem:** Milk and eggs have different supported species, units and quantity constraints. Embedding those branches in each service operation would spread product-specific rules.

**Participants:** ProductionStrategy (contract), BaseProductionStrategy (shared implementation), MilkProductionStrategy and EggProductionStrategy (concrete strategies), ProductionStrategyRegistry (lookup), ProductionService (client).

```plantuml
@startuml
interface ProductionStrategy
abstract class BaseProductionStrategy
class MilkProductionStrategy
class EggProductionStrategy
class ProductionStrategyRegistry
class ProductionService
BaseProductionStrategy ..|> ProductionStrategy
MilkProductionStrategy --|> BaseProductionStrategy
EggProductionStrategy --|> BaseProductionStrategy
ProductionStrategyRegistry --> ProductionStrategy : keyed references
ProductionService --> ProductionStrategyRegistry
ProductionService ..> ProductionStrategy : validate / aggregate
@enduml
```

Actual excerpt from ProductionService.create (nonadjacent lines):

```typescript
const strategy = this.strategies.forProduct(dto.productType);
// Inside the locked animal transaction:
strategy.validate(animal.type, quantity, dto.unit);
```

The registry selects by ProductType. MILK uses LITER and supports COW/SHEEP/GOAT; EGGS uses PIECE and supports CHICKEN, requiring integral quantities. create and update validate through the selected implementation; summary rechecks product/unit via aggregate. The service also coordinates parent locking and record-date checks, which are not delegated to product strategies.

**Alternatives and trade-offs:** A switch would be shorter for two products, but repeats variant rules across workflows as they expand. A rules engine is unnecessary. Strategy adds classes and a registry but isolates meaningful variation. Adding a product still requires enum/schema/constraint, registry, DTO/API and frontend review; no claim of system-wide modification-free extension.

**Evidence:** backend/src/production/domain/production-strategy.ts, production-strategy.registry.ts, production/production.service.ts. Tests: production-strategy.spec.ts exercises species, units, fractional milk, whole eggs, decimal aggregation, registry coverage and polymorphic use.

## 3. Strategy — task transitions (FR-09)

**Problem:** Worker transitions differ from administrator/manager transitions, without changing task persistence.

**Participants:** TaskTransitionStrategy, WorkerTransitionStrategy, ManagerTransitionStrategy, TaskTransitionPolicy (role lookup/validation), TasksService (client).

```plantuml
@startuml
interface TaskTransitionStrategy {
  + allowedTargets(from : TaskStatus) : readonly TaskStatus[]
}
class WorkerTransitionStrategy
class ManagerTransitionStrategy
class TaskTransitionPolicy
class TasksService
WorkerTransitionStrategy ..|> TaskTransitionStrategy
ManagerTransitionStrategy ..|> TaskTransitionStrategy
TaskTransitionPolicy --> TaskTransitionStrategy : role map
TasksService ..> TaskTransitionPolicy
@enduml
```

Actual excerpt:

```typescript
static forRole(role: Role): TaskTransitionStrategy {
  return TaskTransitionPolicy.strategies[role];
}
```

| Current status | Worker | Admin/Manager |
|---|---|---|
| TODO | IN_PROGRESS | IN_PROGRESS |
| IN_PROGRESS | DONE | DONE, TODO |
| DONE | None | TODO, IN_PROGRESS |

Same-status changes and skipped transitions are rejected. TaskAccessPolicy separately checks ownership; guards separately check authentication/roles. A strategy is not an authorization bypass. The role map is static, not injected; adding a role requires modifying registration and authorization rules. Compared with inline conditionals this isolates transition logic, at the cost of additional abstractions.

**Evidence:** backend/src/tasks/domain/task-transition.strategy.ts, task-access.policy.ts, tasks/tasks.service.ts. Tests: tasks/tasks.service.spec.ts covers transitions, worker scope, status conflicts and comments.

## 4. Template Method — production validation

**Problem:** Product variants must share validation order while allowing a specific quantity rule.

**Participants:** BaseProductionStrategy (abstract class and template), MilkProductionStrategy (default hook), EggProductionStrategy (overridden hook).

Actual excerpt (exception messages omitted):

```typescript
validate(animalType: AnimalType, quantity: Prisma.Decimal, unit?: ProductionUnit): void {
  this.assertUnit(unit);
  // Existing implementation rejects unsupported species.
  // Existing implementation rejects non-positive quantity.
  this.validateQuantity(quantity);
}
```

The comments above abbreviate existing checks; this is not a replacement implementation. Actual egg hook:

```typescript
protected override validateQuantity(quantity: Prisma.Decimal): void {
  if (!quantity.isInteger()) {
    throw new BadRequestException('quantity must be a whole number of eggs');
  }
}
```

```plantuml
@startuml
abstract class BaseProductionStrategy {
  + validate(animalType, quantity, unit)
  # validateQuantity(quantity)
  - assertUnit(unit)
}
class MilkProductionStrategy
class EggProductionStrategy {
  # validateQuantity(quantity)
}
MilkProductionStrategy --|> BaseProductionStrategy
EggProductionStrategy --|> BaseProductionStrategy
@enduml
```

The template checks unit, species, positive quantity and then the quantity hook. Strategy selects an object; Template Method shares an algorithm skeleton within its inheritance hierarchy. The base method is not final in TypeScript, so adherence to the skeleton is a design convention, not compiler enforcement. Use composition instead if variation becomes orthogonal or inheritance grows too deep.

**Evidence:** backend/src/production/domain/production-strategy.ts; production-strategy.spec.ts.

## 5. Repository — animal and health persistence

**Problem:** Isolate persistence operations and provide a useful test seam for lifecycle and transaction coordination.

**Participants:** AnimalsService, AnimalsRepository interface, PrismaAnimalsRepository adapter; HealthRecordsService, HealthRecordsRepository interface, PrismaHealthRecordsRepository adapter; PrismaService; AnimalsModule composition root.

Actual token binding:

```typescript
{ provide: ANIMALS_REPOSITORY, useClass: PrismaAnimalsRepository },
{ provide: HEALTH_RECORDS_REPOSITORY, useClass: PrismaHealthRecordsRepository },
```

```plantuml
@startuml
class AnimalsService
interface AnimalsRepository
class PrismaAnimalsRepository
class PrismaService
AnimalsService --> AnimalsRepository : injected port
PrismaAnimalsRepository ..|> AnimalsRepository
PrismaAnimalsRepository --> PrismaService
@enduml
```

The repository exposes animal locking, conditional status updates, earliest record dates and production-existence queries. Health persistence exposes scoped lookup and setArchivedAt rather than physical delete. Concrete repositories in crops, inventory, tasks, users, production and reports also separate queries, but are not universally interface-backed. AuthService and JwtAuthGuard query Prisma directly; crop/inventory services coordinate Prisma transactions. Some ports expose persistence-specific types. Therefore the pattern improves separation but does not guarantee ORM independence.

**Alternatives:** Direct ORM CRUD is simpler for trivial queries; a universal generic repository would obscure feature-specific lock and aggregate operations. Selective abstractions match this project.

**Evidence:** backend/src/animals/animals.repository.ts, animals.module.ts, animals.service.ts, health-records.service.ts; animals.service.spec.ts and health-records.service.spec.ts.

## 6. Ports and adapters — reporting (FR-10)

**Problem:** Reports need animal counts and production totals without calling the full operational services.

**Participants:** AnimalReportSource, ProductionReportSource, PrismaAnimalReportSource, PrismaProductionReportSource, ReportsService, ReportsModule and ProductionModule.

```plantuml
@startuml
class ReportsService
interface AnimalReportSource
interface ProductionReportSource
class PrismaAnimalReportSource
class PrismaProductionReportSource
class ReportsRepository
ReportsService --> AnimalReportSource
ReportsService --> ProductionReportSource
ReportsService --> ReportsRepository
PrismaAnimalReportSource ..|> AnimalReportSource
PrismaProductionReportSource ..|> ProductionReportSource
@enduml
```

ReportsModule binds ANIMAL_REPORT_SOURCE with useExisting to PrismaAnimalReportSource; ProductionModule exports PRODUCTION_REPORT_SOURCE, which wraps PrismaProductionReportSource in a decorator (section 9). Empty implementations and fakes are used in tests, not active production bindings. ReportsRepository still directly aggregates other modules' shared tables. This is selected ports/adapters and ISP/DIP evidence, not a fully hexagonal architecture. Empty sources return intentionally empty data; interface conformance does not imply equality of business results.

**Evidence:** backend/src/reports/ports/, reports/reports.module.ts, reports/reports.service.ts, animals/animal-report.source.ts, production/production-report.source.ts. Tests: reports/reports.service.spec.ts covers empty/fake sources, unit grouping and employee totals.

## 7. DTO mapping and guard chain

Mapper functions separate API representations from internal rows/domain state. toAnimalResponse uses a snapshot, date formatting and computed isArchived; toHealthRecordResponse uses toArchiveState. User projection selects safe fields and toUserResponse returns name/active rather than passwordHash. This is DTO mapping, not a claim of a standalone Fowler Data Mapper persistence architecture. Evidence: animals/animals.mapper.ts and users/users.mapper.ts.

Global APP_GUARD registration runs JwtAuthGuard and RolesGuard; login has LoginThrottlerGuard. The framework orchestrates rejection and continuation. This resembles Chain of Responsibility, but there is no custom handler successor chain, so do not claim an independently implemented GoF Chain of Responsibility. Guards enforce server authorization; frontend route checks do not replace them.

## 8. Factory Method — report exports

**Problem:** The harvest, production and employee task reports can be downloaded as CSV (spreadsheets) or HTML (print, save as PDF). The steps are the same for each format, but the object that writes the file is not, and it must be new for every download because it accumulates output.

**Participants:** ReportExporter (creator, with the `createWriter` factory method), CsvReportExporter and HtmlReportExporter (concrete creators), ReportWriter (product), CsvReportWriter and HtmlReportWriter (concrete products), ReportsController (client).

```mermaid
classDiagram
  class ReportExporter {
    <<abstract>>
    +export(table) ExportedReport
    #createWriter() ReportWriter*
  }
  class CsvReportExporter {
    #createWriter() ReportWriter
  }
  class HtmlReportExporter {
    #createWriter() ReportWriter
  }
  class ReportWriter {
    <<interface>>
    +begin(title, columns)
    +row(cells)
    +end() string
  }
  ReportExporter <|-- CsvReportExporter
  ReportExporter <|-- HtmlReportExporter
  ReportWriter <|.. CsvReportWriter
  ReportWriter <|.. HtmlReportWriter
  ReportExporter ..> ReportWriter : uses
  CsvReportExporter ..> CsvReportWriter : creates
  HtmlReportExporter ..> HtmlReportWriter : creates
  ReportsController ..> ReportExporter : export(table)
```

Actual excerpt:

```typescript
export(table: ReportTable): ExportedReport {
  const writer = this.createWriter();
  writer.begin(table.title, table.columns);
  for (const row of table.rows) writer.row(row);
  // ...
}
```

`export` never names a concrete writer. The writers own the format-specific risks: CSV quoting and spreadsheet formula injection, HTML escaping. A new format needs a writer, an exporter, an `ExportFormat` value and an entry in `REPORT_EXPORTERS`; the compiler rejects a format without an entry. `ReportExporter.export` is also a small Template Method, which is usual for this pattern.

**Alternatives and trade-offs:** A function with a `switch` would be shorter for two formats, but would mix the steps with quoting rules. The cost is one small exporter class per format. Choosing the exporter from `REPORT_EXPORTERS` is a lookup, not the pattern; the pattern is the overridden `createWriter`.

**Evidence:** backend/src/reports/export/report-exporter.ts, report-writer.ts, report-table.ts, reports/reports.controller.ts. Tests: report-exporter.spec.ts (including a third exporter added only in the test) and test/api.int-spec.ts.

## 9. Decorator (GoF) — slow report queries

**Problem:** Production totals and daily series aggregate a table that grows every day. Slow queries should be visible in the log without putting timing code in the Prisma adapter or in ReportsService.

**Participants:** ProductionReportSource (component), PrismaProductionReportSource (concrete component), ProductionReportSourceDecorator (decorator base), SlowQueryLoggingProductionReportSource (concrete decorator), ReportsService (client).

```mermaid
classDiagram
  class ProductionReportSource {
    <<interface>>
    +totals(from, to)
    +daily(from, to)
  }
  class ProductionReportSourceDecorator {
    <<abstract>>
    #inner ProductionReportSource
  }
  ProductionReportSource <|.. PrismaProductionReportSource
  ProductionReportSource <|.. ProductionReportSourceDecorator
  ProductionReportSourceDecorator o--> ProductionReportSource : inner
  ProductionReportSourceDecorator <|-- SlowQueryLoggingProductionReportSource
  ReportsService --> ProductionReportSource
```

Actual wiring in ProductionModule:

```typescript
provide: PRODUCTION_REPORT_SOURCE,
inject: [PrismaProductionReportSource],
useFactory: (source: PrismaProductionReportSource) =>
  new SlowQueryLoggingProductionReportSource(source),
```

The decorator logs a warning when a call takes 500 ms or more, and returns the result or error unchanged. ReportsService still depends only on the interface and was not modified. Only the production source is wrapped; animal counts and ReportsRepository are not timed.

**Alternatives and trade-offs:** Inheriting from PrismaProductionReportSource would tie logging to one adapter. A Nest interceptor would time the whole request, not the query. The cost is one more object between the service and the database.

**Evidence:** backend/src/reports/ports/production-report-source.decorator.ts, production/production.module.ts. Tests: production-report-source.decorator.spec.ts covers forwarding, threshold, errors and stacking.

## 10. State — planting life cycle (FR-06/07)

**Problem:** What a planting allows depends on its status: which status may follow, whether its dates can be edited, whether a harvest can be recorded. These rules were spread over a transition table, three static methods and two `if` checks in PlantingsService, all branching on the same status.

**Participants:** PlantingCycle (context), PlantingState (abstract state), PlantedState, GrowingState, HarvestedState and CancelledState (concrete states), PlantingsService (client).

```mermaid
classDiagram
  class PlantingCycle {
    -state PlantingState
    +status
    +isActive
    +changeStatus(target)
    +assertDetailsEditable()
    +recordHarvest(hasNextPlanting)
  }
  class PlantingState {
    <<abstract>>
    +status
    +isActive
    +changeTo(target) PlantingState
    +assertDetailsEditable()
    +recordHarvest(hasNextPlanting) PlantingState*
  }
  class ActivePlantingState {
    <<abstract>>
  }
  PlantingCycle --> PlantingState : current state
  PlantingState <|-- ActivePlantingState
  ActivePlantingState <|-- PlantedState
  ActivePlantingState <|-- GrowingState
  PlantingState <|-- HarvestedState
  PlantingState <|-- CancelledState
  PlantingsService ..> PlantingCycle
```

| State | May change to | Edit dates | Record a harvest |
|---|---|---|---|
| PLANTED | GROWING, CANCELLED | Yes | Yes, becomes HARVESTED |
| GROWING | CANCELLED | Yes | Yes, becomes HARVESTED |
| HARVESTED | None | No, notes only | Yes, until the next planting on the field |
| CANCELLED | None | No, notes only | No |

Actual excerpt from PlantingsService.createHarvest:

```typescript
const cycle = new PlantingCycle(planting.status);
cycle.recordHarvest(await this.plantings.hasNextPlanting(tx, planting));
```

The service asks the cycle and does not test the status itself. The rules, messages and HTTP codes did not change. The new status is saved by the service under the field lock; the state objects never touch the database.

**State or Strategy?** The class structure is similar. In the task Strategy (section 3) the user's role selects the algorithm and it never replaces itself. Here each state decides which state comes next.

**Alternatives and trade-offs:** A transition table is enough when only the next status varies, which is why Animal keeps one. Plantings also differ in editing and harvesting. The cost is five small classes. A new status still needs the database enum, API and frontend.

**Evidence:** backend/src/crops/domain/planting-state.ts, crops/plantings.service.ts. Tests: planting-state.spec.ts, plantings.service.spec.ts and the planting cases in test/api.int-spec.ts.

## 11. Observer — stock changes (FR-08)

**Problem:** An item that falls to its minimum was visible only when somebody opened the inventory or dashboard page. Putting that reaction inside InventoryService would make the stock transaction responsible for every future reaction as well.

**Participants:** StockChangeSubject (subject), StockObserver (observer interface), LowStockObserver (concrete observer), InventoryService (publishes changes), InventoryModule (subscribes observers).

```mermaid
classDiagram
  class StockChangeSubject {
    -observers Set
    +subscribe(observer)
    +unsubscribe(observer)
    +notify(change)
  }
  class StockObserver {
    <<interface>>
    +onStockChanged(change)
  }
  StockChangeSubject --> StockObserver : notifies
  StockObserver <|.. LowStockObserver
  InventoryService --> StockChangeSubject : notify after commit
```

LowStockObserver writes a warning to the server log when a movement takes the balance to the minimum or below, and a message when it recovers. Further movements on the same side stay silent.

```text
WARN [LowStock] "Dairy feed mix" is low: 5 KG (minimum 10)
```

InventoryService notifies after the transaction commits, so observers never see a movement that was rolled back. An observer that fails is logged; the movement stays recorded and the other observers still run.

**Alternatives and trade-offs:** A direct call would be shorter for one reaction. With the subject, an e-mail or SMS notice is a new class and one `subscribe` line in InventoryModule. Notifications are in memory: a crash between commit and notify loses one, and the low-stock list in the database remains the source of truth. Editing an item's minimum does not notify.

**Evidence:** backend/src/inventory/domain/stock-observer.ts, low-stock.observer.ts, inventory/inventory.service.ts, inventory.module.ts. Tests: stock-observer.spec.ts and inventory.service.spec.ts (no notification when the insert fails).

## 12. TypeScript/NestJS decorators — authentication and errors

A TypeScript `@decorator` is a language feature that runs once, when the class is defined. The GoF Decorator in section 9 is an object that wraps another object with the same interface at run time. They share a name, so state which one is meant.

| Decorator | Kind | What it does |
|---|---|---|
| `@Auth(...roles)` | Composed, metadata only | Joins `@Roles`, bearer security, and the 401/403 Swagger responses, so enforced and documented roles come from one place. The global guards still enforce it. |
| `@ConflictOnUnique(message)` | Method, wraps behavior | Turns a Prisma unique violation into a 409 with a readable message. Other errors pass through. |
| `@CurrentUser()`, `@Public()`, `@Roles()`, `@ApiPaginatedResponse()` | Parameter / metadata | Existing decorators, unchanged |

```typescript
@ConflictOnUnique((dto: CreateFieldDto) => `A field named "${dto.name}" already exists`)
async create(dto: CreateFieldDto): Promise<FieldResponseDto> {
```

`@ConflictOnUnique` replaced nine repeated `try/catch` blocks in the animal, field, crop type, planting and inventory services. It replaces the method by a wrapped version, which is the idea of the GoF pattern applied to a function, but there is no component interface or wrapping object, so it is not presented as the GoF implementation. UsersService keeps its own handler because it also hides unexpected errors.

**Evidence:** backend/src/common/auth/auth.decorator.ts, common/errors/conflict-on-unique.decorator.ts and their spec files.

## 13. DI and selection are not Factory Method

Nest constructs providers and injects constructor dependencies; useClass, useExisting and useFactory are composition bindings. ProductionModule uses a factory provider for the registry. ProductionStrategyRegistry.forProduct looks up existing objects in a map; Animal.fromPersistence is a static creation/reconstitution method. Neither demonstrates the GoF Factory Method pattern (subclass-controlled creation); section 8 does. Do not label Nest's default provider scope as a custom Singleton implementation.

## 14. Defense checklist and limitations

- Lead with production Strategy + Template Method, then State, Observer, Factory Method and Decorator, then task Strategy and repository/ports evidence.
- Be ready to explain the difference between the GoF Decorator (section 9) and `@decorators` (section 12), and between State (section 10) and Strategy (section 3).
- Explain concrete problem, participants, call site, alternative and cost for each.
- Do not claim Abstract Factory, Builder, Facade or other GoF patterns without actual evidence. Enum transition tables, such as the one in Animal, are not the State pattern.
- Test files are inspected evidence, not a fresh passing test run. The five PlantUML examples were rendered locally to SVG; sections 8–11 use Mermaid, which GitHub renders. PR #38 contains detailed class views.
- FE-08 is merged; both known concurrency/filter findings were reproduced and fixed. Task repository locking now protects status and comment mutations while keeping role strategies and access policies separate.

See the [OOP and SOLID assessment](../architecture/oop-solid.md) for strengths, limitations and prioritization.


FE-08 evidence: [QA report](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md) records 579 passing automated tests at feature commit `8606c8d`; [merged develop Backend CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487) passed. The documentation audit did not rerun application tests.
