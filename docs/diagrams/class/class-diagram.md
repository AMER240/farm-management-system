# UML Class Diagram

> Status: Draft derived from the backend source files in the current PR stack.  
> Scope: Domain classes, application services, repository ports/adapters, and selected policies/strategies.  
> This is a code-oriented class diagram, not a copy of the database ERD.

## 1. Domain and Application Class Diagram

```mermaid
classDiagram
direction TB

class Animal {
  -AnimalProps props
  +fromPersistence(props) Animal$
  +assertValidBirthDate(birthDate, today)$ void
  +isArchivedStatus(status)$ boolean
  +allowedTransitions(from)$ AnimalStatus[]
  +id string
  +tagNumber string
  +type AnimalType
  +status AnimalStatus
  +birthDate Date
  +isArchived boolean
  +canReceiveRecords() boolean
  +canTransitionTo(to) boolean
  +changeStatus(to) void
  +assertEditable() void
  +assertCanReceiveRecords() void
  +updateDetails(patch, today, earliestRecordDate) void
  +assertValidRecordDate(recordDate, today) void
  +toSnapshot() AnimalProps
}

class AnimalProps {
  <<interface>>
  +id string
  +tagNumber string
  +name string
  +type AnimalType
  +birthDate Date
  +gender AnimalGender
  +status AnimalStatus
  +createdAt Date
  +updatedAt Date
}

class AnimalDetailsPatch {
  <<interface>>
  +tagNumber string
  +name string
  +type AnimalType
  +birthDate Date
  +gender AnimalGender
}

class AnimalsService {
  +list(query) Paginated~AnimalResponseDto~
  +get(id) AnimalResponseDto
  +getDomainAnimal(id) Animal
  +create(dto) AnimalResponseDto
  +update(id, dto) AnimalResponseDto
}

class AnimalsRepository {
  <<interface>>
  +findMany(filter, skip, take) Promise
  +findById(id) Promise
  +create(data) Promise
  +updateIfStatus(id, expected, data) Promise
  +earliestRecordDate(animalId) Promise
}

class PrismaAnimalsRepository {
  -PrismaService prisma
  +findMany(filter, skip, take) Promise
  +findById(id) Promise
  +create(data) Promise
  +updateIfStatus(id, expected, data) Promise
  +earliestRecordDate(animalId) Promise
}

class HealthRecordsRepository {
  <<interface>>
  +findMany(animalId, filter, skip, take) Promise
  +findForAnimal(animalId, recordId) Promise
  +create(animalId, data) Promise
  +update(recordId, data) Promise
  +delete(recordId) Promise
}

class PrismaHealthRecordsRepository {
  -PrismaService prisma
  +findMany(animalId, filter, skip, take) Promise
  +findForAnimal(animalId, recordId) Promise
  +create(animalId, data) Promise
  +update(recordId, data) Promise
  +delete(recordId) Promise
}

class HealthRecordsService {
  +list(animalId, query) Promise
  +create(animalId, dto) Promise
  +update(animalId, recordId, dto) Promise
  +delete(animalId, recordId) Promise
}

class ProductionStrategy {
  <<interface>>
  +productType ProductType
  +unit ProductionUnit
  +supports(animalType) boolean
  +validate(animalType, quantity, unit) void
  +aggregate(quantities) ProductionTotal
}

class BaseProductionStrategy {
  <<abstract>>
  #producers AnimalType[]
  +supports(animalType) boolean
  +validate(animalType, quantity, unit) void
  +aggregate(quantities) ProductionTotal
  #validateQuantity(quantity) void
}

class MilkProductionStrategy {
  +productType MILK
  +unit LITER
  #producers COW, SHEEP, GOAT
}

class EggProductionStrategy {
  +productType EGGS
  +unit PIECE
  #producers CHICKEN
  #validateQuantity(quantity) void
}

class ProductionStrategyRegistry {
  -strategies Map
  +forProduct(productType) ProductionStrategy
  +all() ProductionStrategy[]
}

class ProductionPolicy {
  +assertCanProduce(animal)$ void
}

class ProducingAnimal {
  <<interface>>
  +type AnimalType
  +status AnimalStatus
  +canReceiveRecords() boolean
  +assertValidRecordDate(recordDate, today) void
}

class ProductionService {
  +list(animalId, query) Promise
  +create(animalId, dto) Promise
  +getSummary(query) Promise
}

class PlantingPolicy {
  +resolveExpectedHarvestDate(plantingDate, growthDays, explicit)$ Date
  +assertExpectedNotBeforePlanting(plantingDate, expected)$ void
  +assertStartsAfterPreviousCycle(plantingDate, previousCycleBound)$ void
  +assertStatusTransition(from, to)$ void
  +assertEditable(status, changesOtherThanNotes)$ void
  +assertHarvestDate(harvestDate, plantingDate, today)$ void
  +assertCanRecordHarvest(status, hasNextPlanting)$ void
  +statusAfterHarvest()$ PlantingStatus
}

class StockPolicy {
  +assertQuantityFitsUnit(unit, quantity, field)$ void
  +assertUnitChangeAllowed(current, next, hasMovements)$ void
  +isLowStock(current, min)$ boolean
  +insufficientStock(available, requested)$ ConflictException
}

class TaskTransitionStrategy {
  <<interface>>
  +allowedTargets(from) TaskStatus[]
}

class WorkerTransitionStrategy {
  +allowedTargets(from) TaskStatus[]
}

class ManagerTransitionStrategy {
  +allowedTargets(from) TaskStatus[]
}

class TaskTransitionPolicy {
  -strategies Record
  +forRole(role)$ TaskTransitionStrategy
  +assertTransition(role, from, to)$ void
}

class PrismaService

Animal ..> AnimalProps : uses
Animal ..> AnimalDetailsPatch : uses
AnimalsService --> AnimalsRepository : injects port
PrismaAnimalsRepository ..|> AnimalsRepository : implements
HealthRecordsService --> HealthRecordsRepository : injects port
PrismaHealthRecordsRepository ..|> HealthRecordsRepository : implements
AnimalsService ..> Animal : creates/uses
ProductionService ..> ProductionStrategyRegistry : selects strategy
ProductionStrategyRegistry o--> ProductionStrategy : contains
BaseProductionStrategy ..|> ProductionStrategy : implements
MilkProductionStrategy --|> BaseProductionStrategy
EggProductionStrategy --|> BaseProductionStrategy
ProductionPolicy ..> ProducingAnimal : depends on contract
Animal ..|> ProducingAnimal : satisfies structurally
PlantingPolicy ..> PlantingStatus : uses
StockPolicy ..> InventoryUnit : uses
WorkerTransitionStrategy ..|> TaskTransitionStrategy
ManagerTransitionStrategy ..|> TaskTransitionStrategy
TaskTransitionPolicy ..> TaskTransitionStrategy : selects by role
PrismaAnimalsRepository --> PrismaService
PrismaHealthRecordsRepository --> PrismaService
```

## 2. Main Responsibilities

| Class / Contract | Responsibility |
|---|---|
| Animal | Encapsulates animal lifecycle, editability, record-date and status-transition rules. |
| AnimalProps | Describes the state required to reconstitute an Animal domain object. |
| AnimalDetailsPatch | Defines the editable animal details accepted by the domain operation. |
| AnimalsService | Coordinates animal use cases and translates between DTOs, domain objects, and repository operations. |
| AnimalsRepository | Persistence port for animal queries and updates. |
| PrismaAnimalsRepository | Prisma-backed adapter implementing the animal persistence port. |
| HealthRecordsRepository | Persistence port for health-record operations. |
| PrismaHealthRecordsRepository | Prisma-backed health-record adapter. |
| HealthRecordsService | Coordinates health-record use cases. |
| ProductionStrategy | Contract for product-specific production validation and aggregation. |
| BaseProductionStrategy | Shared abstract implementation of common production validation and aggregation. |
| MilkProductionStrategy | Milk rules: cows, sheep, and goats; liters. |
| EggProductionStrategy | Egg rules: chickens; whole pieces only. |
| ProductionStrategyRegistry | Resolves a strategy by product type. |
| ProductionPolicy | Product-independent rule preventing new production for archived animals. |
| ProducingAnimal | Narrow contract required by production policy. |
| PlantingPolicy | Pure planting/harvest lifecycle and date rules. |
| StockPolicy | Pure inventory quantity, unit, low-stock, and insufficient-stock rules. |
| TaskTransitionStrategy | Contract for role-specific task status transitions. |
| WorkerTransitionStrategy | Allows workers to move assigned tasks forward. |
| ManagerTransitionStrategy | Allows managers/admins to move tasks forward and reopen them. |
| TaskTransitionPolicy | Selects and applies the transition strategy for a role. |

## 3. OOP and Design Concepts Evidenced in Code

### Encapsulation
`Animal` has a private constructor and private `props`. State changes happen through methods such as `changeStatus` and `updateDetails`, which enforce lifecycle invariants.

### Abstraction and Dependency Inversion
`AnimalsService` receives the `AnimalsRepository` contract through the `ANIMALS_REPOSITORY` injection token. The Prisma adapter implements the contract. The production policy depends on the narrow `ProducingAnimal` interface rather than the concrete Animal class.

### Inheritance and Polymorphism
`MilkProductionStrategy` and `EggProductionStrategy` extend `BaseProductionStrategy` and specialize product-specific rules. Consumers use the `ProductionStrategy` interface.

### Strategy Pattern
Production behavior is selected through `ProductionStrategyRegistry`. Task transition behavior is selected by `TaskTransitionPolicy` based on the user's role.

### Separation of Responsibilities
Services coordinate use cases, repository adapters handle persistence, domain objects/policies enforce business rules, and DTOs define API contracts.

## 4. Important Modeling Notes

- `Animal` is a domain class, not a Prisma model. The Prisma `Animal` row is mapped into it through `Animal.fromPersistence`.
- `Animal` structurally satisfies `ProducingAnimal`; it does not explicitly declare `implements ProducingAnimal` in its source file.
- `AnimalProps`, `AnimalDetailsPatch`, `AnimalsRepository`, `HealthRecordsRepository`, `ProductionStrategy`, `ProducingAnimal`, and `TaskTransitionStrategy` are interfaces/contracts, not instantiable classes.
- `PlantingPolicy`, `StockPolicy`, and `TaskTransitionPolicy` are static policy classes; do not depict them as entities stored in the database.
- NestJS controllers and modules are intentionally omitted from the domain-focused diagram to keep it readable. They belong in a component/module diagram.
- The diagram includes selected classes from the PR stack; it is not a claim that all PRs have been merged into `develop`.

## 5. Source Files Reviewed

- `backend/src/animals/domain/animal.ts`
- `backend/src/animals/animals.repository.ts`
- `backend/src/animals/animals.service.ts`
- `backend/src/animals/animals.module.ts`
- `backend/src/production/domain/production-strategy.ts`
- `backend/src/production/domain/production-strategy.registry.ts`
- `backend/src/production/domain/production-policy.ts`
- `backend/src/crops/domain/planting-policy.ts`
- `backend/src/inventory/domain/stock-policy.ts`
- `backend/src/tasks/domain/task-transition.strategy.ts`

Source branches are the current backend PR branches. Re-check these files after integration into `develop` before approving the final report diagram.
