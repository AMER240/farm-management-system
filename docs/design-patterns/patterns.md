# Design Patterns and SOLID Analysis

> Status: Evidence-based draft.  
> Sources reviewed: backend source files on the current backend PR branches.  
> Important: a pattern is marked implemented only where a concrete implementation exists in the reviewed code. This document does not claim that every module uses every pattern.

## 1. Executive Summary

The backend uses a pragmatic object-oriented design within a NestJS Modular Monolith. The clearest pattern implementations are:

- **Repository Pattern** in Animals and Health Records, using interfaces and Prisma adapters.
- **Strategy Pattern** in Animal Production and Task Status Transitions.
- **Template Method** in the shared BaseProductionStrategy class.
- **Dependency Injection** through NestJS providers and injection tokens.
- **Dependency Inversion** at selected module boundaries, notably Animals and Reports.

The code also contains domain policies and a domain model that support encapsulation and separation of business rules. Not every policy class is a GoF design pattern; these are domain/application design techniques.

## 2. Implemented Patterns

### 2.1 Repository Pattern

**Intent:** Separate application/business logic from data-access details by placing persistence operations behind a repository contract.

**Evidence — Animals and Health Records**
- `AnimalsRepository` and `HealthRecordsRepository` are TypeScript interfaces declared in `animals.repository.ts`.
- `PrismaAnimalsRepository` and `PrismaHealthRecordsRepository` implement those contracts using `PrismaService`.
- `AnimalsService` injects `ANIMALS_REPOSITORY`; `HealthRecordsService` injects `HEALTH_RECORDS_REPOSITORY`.
- `AnimalsModule` maps the tokens to Prisma implementations using `useClass`.

**Benefits:** Services do not need to know Prisma query syntax; repository contracts can be substituted by test doubles; persistence concerns are centralized.

**Scope qualification:** This pattern is not uniformly applied across all modules. For example, `PlantingsService` injects concrete `PlantingsRepository`, `FieldsRepository`, and `CropTypesRepository` classes. The project uses repository abstractions selectively, not a universal repository interface for every entity.

### 2.2 Strategy Pattern — Animal Production

**Intent:** Encapsulate interchangeable algorithms behind a common contract so the caller can select behavior without product-specific conditionals.

**Evidence**
- `ProductionStrategy` defines `supports`, `validate`, and `aggregate`.
- `MilkProductionStrategy` and `EggProductionStrategy` provide different species, unit, and quantity rules.
- `ProductionStrategyRegistry` resolves the strategy for a `ProductType`.
- `ProductionService` uses the registry and the strategy rather than implementing milk/egg validation branches itself.

**Benefits:** Product-specific rules are isolated. A future product can be introduced as another strategy, subject to registering it and adding any required domain/schema/API support.

### 2.3 Strategy Pattern — Task Status Transitions

**Intent:** Select a role-specific transition policy through a common interface.

**Evidence**
- `TaskTransitionStrategy` defines `allowedTargets(from)`.
- `WorkerTransitionStrategy` permits forward-only transitions.
- `ManagerTransitionStrategy` permits forward transitions and reopening.
- `TaskTransitionPolicy` selects a strategy by role and validates the requested transition.

**Benefits:** Role-specific transition rules are isolated from the task service. Adding a new role-specific behavior can be done by adding a strategy and registering it in the policy.

**Scope qualification:** This strategy concerns task status transitions only; it does not replace endpoint-level authentication or authorization guards.

### 2.4 Template Method — BaseProductionStrategy

**Intent:** Define the common algorithm skeleton in a base class while allowing subclasses to customize selected steps.

**Evidence**
- `BaseProductionStrategy.validate` fixes the validation order: unit, species, positive quantity, then product-specific quantity validation.
- It calls the protected hook `validateQuantity`.
- `EggProductionStrategy` overrides the hook to require whole-number quantities.
- `MilkProductionStrategy` uses the default quantity hook, allowing fractional liters.

**Benefits:** Common validation stays consistent while subclasses specialize only the differing rule.

**Distinction:** Strategy and Template Method are both present here: the service selects a product strategy, and the abstract base class defines the validation algorithm used by concrete strategies.

## 3. Dependency Injection and Dependency Inversion

### Dependency Injection (DI)

NestJS constructs providers and supplies dependencies through constructors. Examples include:
- `AnimalsService` receives the repository implementation via `@Inject(ANIMALS_REPOSITORY)`.
- `ProductionService` receives `ProductionStrategyRegistry`, `ProductionRepository`, and `AnimalsService`.
- `ReportsService` receives repository and report-source providers.
- `ProductionModule` creates `ProductionStrategyRegistry` through a `useFactory` provider.

DI is a framework mechanism used to assemble the application. It is not, by itself, proof that every dependency is an abstraction.

### Dependency Inversion Principle (DIP)

**Evidence of DIP at selected boundaries**
- `AnimalsService` depends on the `AnimalsRepository` interface, not `PrismaAnimalsRepository`.
- `HealthRecordsService` depends on `HealthRecordsRepository`.
- `ReportsService` depends on `AnimalReportSource` and `ProductionReportSource` ports injected through tokens.
- `ProductionPolicy` depends on the narrow `ProducingAnimal` contract rather than the concrete Animal class.

**Qualification:** DIP is applied selectively. `PlantingsService` currently depends on concrete repository classes and `PrismaService` for its transaction boundary. It would be inaccurate to claim the entire backend depends exclusively on interfaces.

## 4. Domain Modeling and Object-Oriented Principles

### Encapsulation

The `Animal` domain class has a private constructor and private `props` state. State changes are performed through methods such as `changeStatus` and `updateDetails`, which enforce allowed transitions, archived-state restrictions, and date invariants. This is a concrete example of encapsulation.

### Abstraction

Interfaces such as `AnimalsRepository`, `ProductionStrategy`, `ProducingAnimal`, and report-source ports define contracts without exposing implementation details.

### Inheritance and Polymorphism

`MilkProductionStrategy` and `EggProductionStrategy` extend `BaseProductionStrategy` and specialize the shared validation algorithm. The production service consumes the `ProductionStrategy` abstraction, allowing different concrete strategies to be used polymorphically.

### Composition

Services receive repositories, policies/registries, and other module services as dependencies rather than inheriting from them. This supports replaceable collaborators and avoids deep inheritance hierarchies.

## 5. SOLID Assessment

| Principle | Assessment | Evidence and qualification |
|---|---|---|
| **S — Single Responsibility Principle** | Generally supported; review per class | Controllers handle HTTP mapping; services coordinate use cases; repositories own Prisma access; domain policies own business rules. Some services coordinate multiple operations, which is appropriate for application services, but should be monitored for excessive growth. |
| **O — Open/Closed Principle** | Demonstrated in selected areas | Production strategies allow product-specific behavior to be added through new implementations; task transitions isolate role behavior. New strategies still need registration and related schema/API support. |
| **L — Liskov Substitution Principle** | Supported by the strategy hierarchy | Concrete production strategies honor the common `ProductionStrategy` contract. The shared base class provides consistent validation semantics. Tests should verify all implementations remain substitutable. |
| **I — Interface Segregation Principle** | Supported by focused contracts | `ProducingAnimal` exposes only what production policy needs; repository and report-source ports are scoped to specific capabilities. Avoid combining unrelated module operations into large interfaces. |
| **D — Dependency Inversion Principle** | Partially implemented | Strong examples exist in Animals, Health Records, Reports, and the production policy contract. Some modules, including Crops, still inject concrete repositories and Prisma for transaction coordination. |

### Additional engineering principles

- **DRY:** Shared production validation is centralized in `BaseProductionStrategy`; common date, pagination, decimal, and Prisma error utilities are reused.
- **KISS:** The backend is a single modular application rather than multiple services. The architecture allows simpler modules to avoid unnecessary interfaces/layers.
- **YAGNI:** The current design does not introduce multi-farm tenancy, microservices, or unsupported production types into the initial scope.
- **Low Coupling:** Module exports and narrow ports reduce direct knowledge between modules, though concrete dependencies remain in some areas.
- **High Cohesion:** Domain policies group rules for one business concern, such as planting lifecycle, stock quantities, and animal lifecycle.

## 6. Evidence Matrix for the Academic Presentation

| Concept | Concrete evidence | File |
|---|---|---|
| Repository Pattern | `AnimalsRepository` + `PrismaAnimalsRepository` | `animals/animals.repository.ts` |
| Repository Pattern | `HealthRecordsRepository` + Prisma adapter | `animals/animals.repository.ts` |
| Strategy Pattern | `ProductionStrategy`, Milk/Egg strategies, registry | `production/domain/production-strategy.ts`, `production-strategy.registry.ts` |
| Template Method | `BaseProductionStrategy.validate` + `validateQuantity` hook | `production/domain/production-strategy.ts` |
| Strategy Pattern | Worker/Manager transition strategies | `tasks/domain/task-transition.strategy.ts` |
| DI + DIP | Token injection and `useClass` binding | `animals/animals.module.ts`, `animals/animals.service.ts` |
| DIP | Report-source ports | `reports/ports/*`, `reports/reports.service.ts` |
| Encapsulation | Private Animal state and controlled methods | `animals/domain/animal.ts` |
| ISP | Narrow `ProducingAnimal` contract | `production/domain/production-policy.ts` |
| Domain Policy | Planting and stock invariants | `crops/domain/planting-policy.ts`, `inventory/domain/stock-policy.ts` |

## 7. What We Should Not Claim

To keep the defense technically accurate:
- Do not say every module implements Repository Pattern through an interface.
- Do not say NestJS Dependency Injection automatically means DIP is fully satisfied.
- Do not call every policy class a Strategy Pattern.
- Do not claim Factory Method is implemented merely because a provider uses `useFactory`; the factory provider is NestJS dependency configuration, not necessarily a domain Factory Method pattern.
- Do not claim Observer, Adapter, or Singleton as project design patterns without concrete domain-level evidence and a justified use.
- Do not claim all SOLID principles are perfectly satisfied; explain the specific evidence and remaining limitations.

## 8. Reviewed Source Files

- `backend/src/animals/animals.repository.ts`
- `backend/src/animals/animals.module.ts`
- `backend/src/animals/animals.service.ts`
- `backend/src/animals/domain/animal.ts`
- `backend/src/production/domain/production-strategy.ts`
- `backend/src/production/domain/production-strategy.registry.ts`
- `backend/src/production/domain/production-policy.ts`
- `backend/src/production/production.module.ts`
- `backend/src/production/production.service.ts`
- `backend/src/tasks/domain/task-transition.strategy.ts`
- `backend/src/crops/domain/planting-policy.ts`
- `backend/src/inventory/domain/stock-policy.ts`
- `backend/src/reports/reports.service.ts`
- `backend/src/reports/reports.repository.ts`

The source files are from the current backend PR branches. Re-check after merge into `develop` and update this analysis if the implementation changes.
