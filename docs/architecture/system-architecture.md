# System Architecture

> Status: Proposed architectural guideline based on the current backend implementation and open Pull Requests.  
> Scope: Initial single-farm deployment.  
> Stack: Next.js + React, NestJS, TypeScript, Prisma, PostgreSQL.

## 1. Architectural Style

The project adopts a **Modular Monolith with Layered Architecture inside backend modules**.

- **Modular Monolith**: one NestJS backend application and one PostgreSQL database, organized into cohesive business modules.
- **Layered Architecture**: each module separates HTTP handling, application/use-case coordination, domain rules, and persistence where those responsibilities are needed.
- **Dependency Injection**: NestJS manages module dependencies and injected implementations.
- **Prisma**: persistence technology used by repository/adapters to access PostgreSQL.

This is preferred over microservices because the project is a medium-sized university application, has a five-person team and an eight-week delivery window, and does not require independent service deployment or distributed transactions.

This document is a guideline, not a requirement to create every possible layer or folder in every module. Keep the design proportionate to the module's actual complexity.

## 2. High-Level System Context

```mermaid
flowchart TB
    U[Farm users: ADMIN / MANAGER / WORKER]
    FE[Next.js + React frontend]
    API[NestJS REST API]
    DB[(PostgreSQL)]
    ORM[Prisma ORM]

    U --> FE
    FE <-->|HTTP / JSON, Bearer token| API
    API --> ORM
    ORM <--> DB
```

The frontend communicates with the backend through the versioned REST API. The backend is responsible for authentication, authorization, input validation, business rules, and data integrity. The frontend may improve the user experience with route guards and role-aware UI, but frontend restrictions are not a security boundary.

The initial deployment manages one farm per installation. Separate farms use independent installations and databases; multi-tenancy is not part of this design.

## 3. Backend Module Boundaries

The NestJS application is organized around business capabilities. The current backend work identifies these modules:

| Module | Main responsibility |
|---|---|
| Auth | Login, token handling, current-user authentication |
| Users | User accounts, roles, activation/deactivation |
| Animals | Animal records and lifecycle |
| Production | Milk and egg production records and summaries |
| Crops | Fields, crop types, planting cycles, harvests |
| Inventory | Inventory items, stock movements, low-stock alerts |
| Tasks | Employee tasks, status transitions, comments |
| Reports | Operational summaries and date-filtered reports |
| Prisma / Infrastructure | Database client, configuration, shared technical services |

Modules should own their use cases and business rules. Cross-module collaboration should happen through exported providers, narrow interfaces/ports, or application-level contracts—not by reaching into another module's internal persistence implementation.

Avoid circular module dependencies. If two modules need to know too much about each other's internals, reconsider the boundary or introduce a small shared contract.

## 4. Recommended Internal Layers

Use the following dependency direction where the module's complexity justifies it:

```mermaid
flowchart TB
    C[Controller / HTTP Adapter]
    A[Application Service / Use Case]
    D[Domain Model and Policies]
    P[Repository Port / Interface]
    R[Prisma Repository Adapter]
    DB[(PostgreSQL)]

    C --> A
    A --> D
    A --> P
    R -. implements .-> P
    R --> DB
```

### Controller

- Defines HTTP routes and status codes.
- Receives validated DTOs and authenticated user context.
- Delegates work to an application service.
- Maps the result to an HTTP response.
- Must not contain business rules or direct Prisma queries.

### Application Service

- Implements and coordinates a use case.
- Coordinates domain objects/policies and repository operations.
- Defines transaction boundaries when a use case changes multiple records.
- Must not become a dumping ground for unrelated business rules.

### Domain Model and Policies

- Represent important business concepts and invariants.
- Enforce rules that must remain true regardless of which controller or UI invokes them.
- Prefer small focused policies/value objects when a rule does not belong to one entity.
- Use classes when they protect state or behavior; do not create classes only to demonstrate OOP.

### Repository Port and Adapter

- Introduce a repository interface/port when it provides a useful boundary between business logic and persistence, supports testing, or hides non-trivial queries.
- Implement the port with a Prisma adapter.
- Keep Prisma-specific queries and persistence mapping out of controllers and domain logic.
- A simple module does not need multiple repository abstractions for trivial operations. Apply the pattern consistently where it adds value, not mechanically.

### DTO and Validation

- DTOs define API input/output contracts.
- Use class-validator / class-transformer and the global ValidationPipe for request validation.
- Validate business invariants again in the domain/application layer when they cannot be guaranteed by DTO validation alone.
- Database constraints remain the final protection for data integrity and concurrency-sensitive invariants.

## 5. Suggested Module Folder Shape

Use this as a flexible example, not a mandatory template:

```text
animals/
├── domain/
│   ├── animal.ts
│   └── animal-policy.ts
├── dto/
│   ├── create-animal.dto.ts
│   └── update-animal.dto.ts
├── repositories/
│   ├── animals.repository.ts
│   └── prisma-animals.repository.ts
├── animals.controller.ts
├── animals.service.ts
└── animals.module.ts
```

A module may omit a folder or combine small files when no separate responsibility exists. Prefer a clear, compact module over empty layers and boilerplate.

## 6. Dependency and Security Rules

1. Controllers depend on application services, not Prisma directly.
2. Application services depend on domain behavior and, where appropriate, repository interfaces.
3. Prisma adapters implement persistence ports and own database queries.
4. Domain rules must not depend on NestJS HTTP request/response objects or Prisma client APIs.
5. Cross-module dependencies must use public module exports or narrow contracts.
6. Authentication and role authorization are enforced by backend guards/policies.
7. DTO validation, database constraints, and transactional operations complement one another; none replaces all the others.
8. Avoid returning password hashes or internal persistence-only fields from API responses.

## 7. Data Integrity and Transactions

Use PostgreSQL constraints and transactions for invariants that must hold under concurrent requests.

Examples already described in the backend implementation work include:
- A partial unique index to allow only one active planting cycle per field.
- Positive quantity/area checks and non-negative inventory balances.
- Atomic stock movement and balance updates.
- Row locking for planting/harvest operations where needed.
- Foreign-key restrictions to preserve historical relationships.

Keep business-friendly error handling at the application/API boundary. Do not rely only on frontend validation for these rules.

## 8. Object-Oriented Design and Patterns

Use OOP where it expresses real domain behavior:

- **Encapsulation**: protect state changes behind methods that enforce invariants.
- **Abstraction**: define interfaces/ports for meaningful boundaries.
- **Polymorphism**: use interchangeable strategies where behavior genuinely varies.
- **Composition**: prefer composing policies and services over deep inheritance.

Patterns evidenced in current PR descriptions/code changes and suitable for documentation after full review:

| Pattern / concept | Current evidence | Intended purpose |
|---|---|---|
| Repository | Repository interfaces and Prisma adapters in Animals/Health and other backend modules | Separate business logic from persistence |
| Strategy | Production strategies; task transition strategies | Encapsulate interchangeable validation/transition rules |
| Dependency Inversion | Report source ports and injected repository tokens | Depend on abstractions at module boundaries |
| Domain Model / Encapsulation | Animal domain class owns lifecycle transitions and date rules | Keep entity invariants close to the domain concept |

Do not claim a pattern is implemented in every module. Final pattern documentation must cite concrete classes/files and explain why the pattern is useful there.

## 9. Frontend Architectural Guideline

The Next.js frontend should separate:
- Route pages and layouts.
- Reusable UI components.
- Feature-specific components and types.
- API client/services.
- Authentication/session handling.
- Form validation and presentation state.

Keep API communication out of deeply nested presentational components where practical. Reuse typed API contracts and centralize bearer-token handling and error mapping. The frontend may hide actions the current role cannot perform, but the backend remains authoritative.

The exact frontend folder structure should follow the existing implementation rather than forcing a large restructuring late in the project.

## 10. Current Evidence and Verification Status

The architectural direction is supported by the current backend PR work:

- PR #19 documents the initial controller → service → domain policy → repository → Prisma/PostgreSQL flow, repository classes, task strategies, report ports, validation, and database-level integrity.
- PR #28 adds an Animal domain model, repository interfaces with Prisma adapters, and lifecycle rules.
- PR #29 adds production strategies and a strategy registry.

These are Pull Request changes, not proof that all work is merged into `develop`. Verify the final merged code before marking any architectural element as fully implemented.

## 11. Architecture Quality Checklist

Before accepting a module or architectural change, review:

- Does each module have a clear business responsibility?
- Are controllers thin and free of database queries?
- Are business invariants enforced outside the UI?
- Are repository abstractions used where they provide value rather than mechanically?
- Are dependencies directed toward stable contracts?
- Are database writes transactional where consistency requires it?
- Are authorization rules enforced on the backend?
- Are unit and integration tests present for critical business rules?
- Does the design avoid unnecessary layers, inheritance, and abstractions?
- Does documentation match the merged code?

## 12. Decision Summary

**Adopt:** Modular Monolith + pragmatic Layered Architecture + NestJS Dependency Injection + Prisma/PostgreSQL.

**Do not adopt:** Microservices, mandatory identical layers in every module, or artificial design patterns.

The architecture should remain simple enough to finish within the course schedule and strong enough to demonstrate OOP, SOLID, low coupling, high cohesion, and maintainable design.
