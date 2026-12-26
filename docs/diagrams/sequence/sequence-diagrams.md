# UML Sequence Diagrams

> Status: reviewed implementation baseline, pending owner review; FE-08 merged.
> Source: develop at [c378744](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/src), 2026-12-16.
> Related drafts: [Requirements #27](https://github.com/AMER240/farm-management-system/pull/27), [Architecture #35](https://github.com/AMER240/farm-management-system/pull/35), [Use Cases #37](https://github.com/AMER240/farm-management-system/pull/37), [Classes #38](https://github.com/AMER240/farm-management-system/pull/38), [Patterns #39](https://github.com/AMER240/farm-management-system/pull/39).

## 1. Scope and notation

These diagrams represent selected implemented backend interaction paths, not a new proposed design or proof of browser integration. All routes are relative to /api/v1. UI denotes the requesting client; rendering, refetch and error presentation are abstracted. For protected operations, the common guard/pipeline sequence in SD-02 is a precondition. On protected routes, guards and validation run before the controller delegates to a service. Task ownership is checked inside the service. Errors propagate through the Nest HTTP exception boundary; arrows returning HTTP status to the client summarize this boundary, not direct service-to-browser communication. Transaction groups describe the logical callback scope; repositories use the same transaction client where indicated. Database arrows summarize actual query effects; BEGIN/COMMIT/ROLLBACK are transaction-manager operations, not manual SQL calls in services. The 12 Mermaid diagrams cover 11 scenario groups. SD-08 has separate status and comment flows.

| ID | Scenario | Use case | Requirement | Endpoint |
|---|---|---|---|---|
| SD-01 | Login | UC-01 | FR-01 | POST /auth/login |
| SD-02 | Protected request | Cross-cutting | FR-01, NFR-01 | All protected endpoints |
| SD-03 | Register animal | UC-08 | FR-03 | POST /animals |
| SD-04 | Record production | UC-15 | FR-05 | POST /animals/:animalId/production-records |
| SD-05 | Create planting | UC-22 | FR-07 | POST /plantings |
| SD-06 | Record harvest | UC-23 | FR-07 | POST /plantings/:id/harvests |
| SD-07 | Record stock movement | UC-28 | FR-08 | POST /inventory/movements |
| SD-08a | Change task status | UC-30, UC-35 | FR-09 | PATCH /tasks/:id/status |
| SD-08b | Add a task comment | UC-31, UC-36 | FR-09 | POST /tasks/:id/comments |
| SD-09 | Archive/restore health record | UC-12/13 | FR-04 | POST /animals/:animalId/health-records/:recordId/archive or restore |
| SD-10 | Dashboard summary | UC-38 | FR-10 | GET /reports/summary |
| SD-11 | Employee task report | UC-40 | FR-10 | GET /reports/tasks |

## 2. SD-01 — Login

```mermaid
sequenceDiagram
    autonumber
    actor U as Client
    participant G as LoginThrottlerGuard
    participant V as ValidationPipe
    participant C as AuthController
    participant S as AuthService
    participant DB as PostgreSQL via PrismaService
    participant J as JwtService
    U->>G: POST /auth/login
    Note over G: Public route bypasses global JWT and role guards
    alt Rate limit exceeded
        G-->>U: 429
    else Rate permitted
        G->>V: Validate credentials DTO
        alt Invalid DTO
            V-->>U: 400
        else Valid DTO
            V->>C: login(dto)
            C->>S: login(dto)
            S->>DB: user.findUnique(email)
            DB-->>S: Credentials row or null
            S->>S: verifyPassword or verifyAgainstDummy
            alt Invalid password or inactive/missing account
                S-->>U: 401
            else Valid credentials
                opt Legacy password hash
                    S->>S: hashPassword
                    S->>DB: Conditional updateMany with old hash and active flag
                end
                S->>DB: Re-read active user and credentials
                DB-->>S: Current row or null
                S->>S: Reverify changed hash when necessary
                alt Account no longer valid
                    S-->>U: 401
                else Account valid
                    S->>J: signAsync(sub, role)
                    J-->>S: accessToken
                    S->>S: toUserResponse(current)
                    S-->>C: Token and safe profile
                    C-->>U: 200 OK
                end
            end
        end
    end
```

The legacy hash update is conditional so it does not overwrite a concurrent password change. No encompassing login transaction is claimed. Unexpected authentication errors are mapped to 500. Browser SessionProvider stores the token in memory, not persistent storage.

## 3. SD-02 — Protected request pipeline

```mermaid
sequenceDiagram
    autonumber
    actor U as Client
    participant A as JwtAuthGuard
    participant J as JwtService
    participant DB as PostgreSQL via PrismaService
    participant R as RolesGuard
    participant V as Nest validation pipes
    participant C as Controller
    participant S as Application service
    U->>A: Request with Bearer token
    A->>A: Check Bearer scheme and token presence
    break Missing token or wrong scheme
        A-->>U: 401
    end
    A->>J: verifyAsync(token)
    Note over A,J: On verified payload check subject UUID and role claim
    alt Invalid or expired token or invalid payload
        A-->>U: 401
    else Valid token
        A->>DB: Find active account by subject
        DB-->>A: Current id and role or null
        alt Missing or inactive account
            A-->>U: 401
        else Active account
            A->>A: Attach current user to request
            A->>R: Continue guard pipeline
            R->>R: Read handler/class Roles metadata
            alt Role forbidden
                R-->>U: 403
            else Allowed
                R->>V: Continue request pipeline
                alt Invalid DTO/parameter
                    V-->>U: 400
                else Valid input
                    V->>C: Invoke handler
                    C->>S: Delegate use case
                    S-->>C: Result or exception
                    C-->>U: HTTP response via Nest
                end
            end
        end
    end
```

Role metadata can be absent, in which case authentication alone is required. The role attached to the request comes from the current database row, not the JWT role claim. Task ownership is an additional application-level check.

## 4. SD-03 — Register animal

```mermaid
sequenceDiagram
    autonumber
    actor U as ADMIN / MANAGER
    participant C as AnimalsController
    participant S as AnimalsService
    participant A as Animal
    participant R as PrismaAnimalsRepository
    participant DB as PostgreSQL
    U->>C: POST /animals (authorized, validated)
    C->>S: create(dto)
    S->>S: parseDateOnly(birthDate)
    S->>A: assertValidBirthDate(birthDate, todayUtc)
    alt Birth date in future
        A-->>S: BadRequestException
        S-->>U: 400
    else Valid date
        S->>R: create(animal data)
        R->>DB: INSERT Animal (default ACTIVE)
        alt Duplicate tag number
            DB-->>R: P2002
            R-->>S: Unique error
            S->>S: rethrowUnique
            S-->>U: 409
        else Insert succeeds
            DB-->>R: Row
            R-->>S: Row
            S->>A: fromPersistence(row)
            S->>S: toAnimalResponse
            S-->>C: AnimalResponseDto
            C-->>U: 201
        end
    end
```

The injected AnimalsRepository port is bound to PrismaAnimalsRepository. Creation is a single write; the domain object is reconstituted after insertion.

## 5. SD-04 — Record production

```mermaid
sequenceDiagram
    autonumber
    actor U as ADMIN / MANAGER
    participant C as ProductionController
    participant S as ProductionService
    participant G as ProductionStrategyRegistry
    participant A as AnimalsService
    participant R as PrismaAnimalsRepository
    participant P as ProductionPolicy
    participant D as Animal
    participant T as ProductionStrategy
    participant W as ProductionRepository
    participant DB as PostgreSQL
    U->>C: POST production record (authorized, validated)
    C->>S: create(animalId, dto)
    S->>S: Parse date and Decimal quantity
    S->>G: forProduct(dto.productType)
    G-->>S: Milk or Egg strategy
    S->>A: withLockedAnimal(animalId, callback)
    A->>R: withAnimalLock(id, work)
    R->>DB: BEGIN, then SELECT Animal FOR UPDATE
    R->>A: Invoke work(tx)
    A->>A: getDomainAnimal(id, tx)
    A->>R: findById(id, tx)
    R->>DB: SELECT Animal
    R-->>A: Row or null
    alt Animal missing
        A-->>R: NotFoundException
        R->>DB: ROLLBACK
        S-->>U: 404
    else Animal exists
        A->>D: fromPersistence(row)
        A->>S: Invoke callback(animal, tx)
        S->>P: assertCanProduce(animal)
        Note over P,D: canReceiveRecords checks terminal state
        S->>D: assertValidRecordDate(date, todayUtc)
        S->>T: validate(animal.type, quantity, unit)
        alt Archived animal or invalid date/species/unit/quantity
            Note over S,T: First failure skips later checks
            S-->>R: Exception propagates
            R->>DB: ROLLBACK
            S-->>U: 409 archived / 400 invalid
        else Valid
            S->>W: create(tx, record data)
            W->>DB: INSERT ProductionRecord
            W-->>S: Created row
            S->>S: toProductionResponse
            S-->>A: Callback result
            A-->>R: Work result
            R->>DB: COMMIT
            R-->>A: Result
            A-->>S: Response DTO
            S-->>C: Response DTO
            C-->>U: 201
        end
    end
```

Production creation selects the strategy before opening the shared animal transaction. The same parent lock serializes lifecycle changes and health/production writes. Existing production corrections/deletion are allowed on terminal animals, unlike creation. Any persistence failure rolls back.

## 6. SD-05 — Create planting

```mermaid
sequenceDiagram
    autonumber
    actor U as ADMIN / MANAGER
    participant C as PlantingsController
    participant S as PlantingsService
    participant F as FieldsRepository
    participant K as CropTypesRepository
    participant A as ArchivePolicy
    participant P as PlantingPolicy
    participant R as PlantingsRepository
    participant DB as PostgreSQL via Prisma
    U->>C: POST /plantings (authorized, validated)
    C->>S: create(dto)
    S->>S: parseDateOnly(plantingDate)
    S->>DB: BEGIN transaction via PrismaService
    S->>F: lockForUpdate(tx, fieldId)
    F->>DB: Lock field row
    F-->>S: Field or null
    S->>A: assertActive(field.archivedAt)
    S->>K: lock(tx, cropTypeId, share)
    K->>DB: Shared lock on crop type
    K-->>S: Crop type or null
    S->>A: assertActive(cropType.archivedAt)
    S->>P: resolveExpectedHarvestDate(...)
    S->>R: findActiveOnField(tx, fieldId)
    R-->>S: Active planting or null
    S->>R: previousCycleBound(tx, fieldId)
    R-->>S: Date boundary or null
    S->>P: assertStartsAfterPreviousCycle(...)
    alt Missing/archived resource, active cycle or invalid dates
        Note over S,R: First failed check aborts callback
        S->>DB: ROLLBACK via Prisma
        S-->>U: 404 / 409 / 400
    else Checks pass
        S->>R: create(tx, planting data)
        R->>DB: INSERT Planting
        alt Unique index conflict
            DB-->>R: Unique violation
            S->>DB: ROLLBACK via Prisma
            S-->>U: 409
        else Insert succeeds
            R-->>S: Created row
            S->>DB: COMMIT via Prisma
            S->>S: toPlantingResponse(created, null)
            S-->>C: DTO
            C-->>U: 201
        end
    end
```

Missing rows are rejected before their archive check. Field locking and crop shared locking protect against concurrent archive operations; the partial unique index backs up active-cycle uniqueness. A previous cycle bound violation returns 409; invalid expected date returns 400.

## 7. SD-06 — Record harvest

```mermaid
sequenceDiagram
    autonumber
    actor U as ADMIN / MANAGER
    participant C as PlantingsController
    participant S as PlantingsService
    participant R as PlantingsRepository
    participant F as FieldsRepository
    participant A as ArchivePolicy
    participant P as PlantingPolicy
    participant L as PlantingCycle
    participant DB as PostgreSQL via Prisma
    U->>C: POST /plantings/:id/harvests (authorized, validated)
    C->>S: createHarvest(id, dto)
    S->>S: parseDateOnly(harvestDate)
    S->>DB: BEGIN transaction via PrismaService
    S->>S: lockPlanting(tx, id)
    S->>R: findPlain(id, tx)
    R-->>S: Planting or null
    S->>F: lockForUpdate(tx, fieldId)
    F-->>S: Locked field
    S->>R: findPlain(id, tx)
    R-->>S: Re-read current planting
    S->>A: assertActive(fieldArchivedAt)
    S->>R: hasNextPlanting(tx, planting)
    R-->>S: Boolean
    S->>L: recordHarvest(hasNextPlanting)
    L->>L: current state allows it and gives the next state
    S->>P: assertHarvestDate(date, plantingDate, todayUtc)
    alt Missing cycle / archived field / ineligible cycle / invalid date
        Note over S,L: First failed check aborts callback
        S->>DB: ROLLBACK via Prisma
        S-->>U: 404 / 409 / 400
    else Harvest allowed
        opt Status PLANTED or GROWING
            L-->>S: status HARVESTED
            S->>R: update(tx, id, status)
            R->>DB: UPDATE Planting
        end
        S->>R: createHarvest(tx, harvest data)
        R->>DB: INSERT Harvest
        alt Write fails
            S->>DB: ROLLBACK both writes via Prisma
            S-->>U: Error
        else Success
            R-->>S: Harvest row
            S->>DB: COMMIT via Prisma
            S->>S: toHarvestResponse
            S-->>C: DTO
            C-->>U: 201
        end
    end
```

The first read identifies the field; the field lock is acquired before re-reading the cycle. CANCELLED cycles are rejected; HARVESTED cycles may accept further harvests only if no newer non-cancelled cycle exists on the same field. The repository compares createdAt values in hasNextPlanting. The status update precedes harvest insertion inside the same transaction. Archived crop types do not prevent an existing cycle from completing. No automatic stock movement is performed.

## 8. SD-07 — Record stock movement

```mermaid
sequenceDiagram
    autonumber
    actor U as ADMIN / MANAGER
    participant C as InventoryController
    participant S as InventoryService
    participant R as InventoryRepository
    participant A as ArchivePolicy
    participant P as StockPolicy
    participant N as StockChangeSubject
    participant DB as PostgreSQL via Prisma
    U->>C: POST /inventory/movements (authorized, validated)
    C->>S: createMovement(dto, user)
    S->>S: Convert quantity to Decimal
    S->>DB: BEGIN transaction via PrismaService
    S->>R: lockItem(tx, itemId)
    R->>DB: SELECT id FOR UPDATE, then read item via findItem
    R-->>S: Item or null
    alt Missing item
        S->>DB: ROLLBACK via Prisma
        S-->>U: 404
    else Item exists
        S->>A: assertActive(item.archivedAt)
        S->>P: assertQuantityFitsUnit(unit, quantity)
        alt Archived item or invalid unit quantity
            S->>DB: ROLLBACK via Prisma
            S-->>U: 409 / 400
        else Valid
            S->>R: applyToBalance(tx, id, type, quantity)
            alt IN
                R->>DB: Increment balance
            else OUT
                R->>DB: Decrement only if balance >= quantity
            end
            R-->>S: New balance or null
            alt Insufficient stock
                S->>P: insufficientStock(available, requested)
                S->>DB: ROLLBACK via Prisma
                S-->>U: 409
            else Balance updated
                S->>R: createMovement(tx, balanceAfter, user.id, ...)
                R->>DB: INSERT immutable ledger row
                alt Insert fails
                    S->>DB: ROLLBACK balance and ledger via Prisma
                    S-->>U: Error
                else Insert succeeds
                    R-->>S: Movement row
                    S->>DB: COMMIT via Prisma
                    S->>N: notify(change)
                    N->>N: call each observer, log failures
                    S->>S: toMovementResponse
                    S-->>C: DTO
                    C-->>U: 201
                end
            end
        end
    end
```

The item lock also serializes unit changes and archive/restore. Positive quantity is validated in the request and DB; StockPolicy specifically validates whole PIECE quantities. The creator is taken from authenticated user context, not from a client-supplied creator ID.

## 9. SD-08 — Change task status and add comment

### SD-08a — Change task status

```mermaid
sequenceDiagram
    autonumber
    actor U as Farm user
    participant C as TasksController
    participant S as TasksService
    participant R as TasksRepository
    participant A as TaskAccessPolicy
    participant P as TaskTransitionPolicy
    participant T as TaskTransitionStrategy
    participant DB as PostgreSQL
    U->>C: PATCH /tasks/:id/status
    C->>S: updateStatus(id, dto, user)
    S->>R: withLockedTask(id, callback)
    R->>DB: BEGIN, then SELECT Task FOR UPDATE
    DB-->>R: Current task or null
    R->>S: Invoke callback(task, tx)
    alt Missing task
        S-->>R: NotFoundException
        R->>DB: ROLLBACK
        C-->>U: 404
    else Task exists
        S->>A: assertCanAccess(task, user)
        alt Worker no longer assigned
            A-->>S: ForbiddenException
            S-->>R: Propagate exception
            R->>DB: ROLLBACK
            C-->>U: 403
        else Authorized
            S->>P: assertTransition(role, current.status, target)
            opt Target differs from current status
                P->>P: forRole(role)
                P->>T: allowedTargets(current.status)
                T-->>P: Allowed targets
            end
            alt Invalid or repeated transition
                P-->>S: ConflictException
                S-->>R: Propagate exception
                R->>DB: ROLLBACK
                C-->>U: 409
            else Valid
                S->>R: update(id, data, tx)
                R->>DB: UPDATE Task within transaction
                DB-->>R: Updated task with refs
                R-->>S: Updated task
                S->>S: toTaskResponse
                S-->>R: Callback DTO
                R->>DB: COMMIT
                R-->>S: DTO
                S-->>C: DTO
                C-->>U: 200
            end
        end
    end
```

DONE sets completedAt; other states clear it. The transaction locks the current task before checking ownership and transition. Competing reassignment and status writes serialize on the same row; a former assignee is rejected before mutation if reassignment committed first. Unexpected write failures roll back. The previous conditional status update is no longer used.

### SD-08b — Add a task comment

```mermaid
sequenceDiagram
    autonumber
    actor U as Farm user
    participant C as TasksController
    participant S as TasksService
    participant R as TasksRepository
    participant A as TaskAccessPolicy
    participant DB as PostgreSQL
    U->>C: POST /tasks/:id/comments
    C->>S: addComment(id, dto, user)
    S->>R: withLockedTask(id, callback)
    R->>DB: BEGIN, then SELECT Task FOR UPDATE
    DB-->>R: Current task or null
    R->>S: Invoke callback(task, tx)
    alt Missing task
        S-->>R: NotFoundException
        R->>DB: ROLLBACK
        C-->>U: 404
    else Task exists
        S->>A: assertCanAccess(task, user)
        alt Worker no longer assigned
            A-->>S: ForbiddenException
            S-->>R: Propagate ForbiddenException
            R->>DB: ROLLBACK
            C-->>U: 403
        else Authorized
            S->>R: createComment(data, tx)
            R->>DB: INSERT TaskComment
            R-->>S: Comment with user ref
            S-->>R: Mapped comment DTO
            R->>DB: COMMIT
            R-->>S: DTO
            S-->>C: DTO
            C-->>U: 201
        end
    end
```

The same row lock protects comment insertion against concurrent reassignment. PostgreSQL regression cases in FE-08 verify both former-assignee mutation paths return 403 without unauthorized changes. These diagrams summarize exception propagation through NestJS rather than direct service-to-client communication.

## 10. SD-09 — Archive or restore health record

```mermaid
sequenceDiagram
    autonumber
    actor U as ADMIN / MANAGER
    participant C as HealthRecordsController
    participant S as HealthRecordsService
    participant A as AnimalsService
    participant R as PrismaAnimalsRepository
    participant H as PrismaHealthRecordsRepository
    participant DB as PostgreSQL
    U->>C: POST archive or restore (authorized, validated)
    C->>S: archive or restore(animalId, recordId)
    S->>A: withLockedAnimal(animalId, callback)
    A->>R: withAnimalLock(id, work)
    R->>DB: BEGIN, then SELECT Animal FOR UPDATE
    R->>A: Invoke work(tx)
    A->>A: getDomainAnimal(id, tx)
    A->>R: findById(id, tx)
    R-->>A: Animal row or null
    alt Missing animal
        A-->>R: NotFoundException
        R->>DB: ROLLBACK
        S-->>U: 404
    else Animal exists
        A->>S: Invoke callback(animal, tx)
        S->>S: assertOwned(tx, animalId, recordId)
        S->>H: findForAnimal(tx, animalId, recordId)
        H-->>S: Record or null
        alt Missing or wrong parent
            S-->>R: NotFoundException propagates
            R->>DB: ROLLBACK
            S-->>U: 404
        else Record exists
            alt Already in requested state
                S->>S: Keep existing row and timestamp
            else State changes
                S->>H: setArchivedAt(tx, recordId, now or null)
                H->>DB: UPDATE HealthRecord.archivedAt
                H-->>S: Updated row
            end
            S->>S: toHealthRecordResponse
            S-->>A: Callback result
            A-->>R: Work result
            R->>DB: COMMIT
            R-->>A: Result
            A-->>S: DTO
            S-->>C: DTO
            C-->>U: 200
        end
    end
```

Existing health records may be archived/restored even on SOLD/DECEASED animals. There is no physical deletion; the deprecated DELETE alias invokes archive and returns 204. Default history excludes archived rows; explicit archived filters expose them. Field/crop/inventory archival use their own transaction/eligibility methods rather than this animal callback.

## 11. SD-10 — Dashboard summary

```mermaid
sequenceDiagram
    autonumber
    actor U as ADMIN / MANAGER
    participant C as ReportsController
    participant S as ReportsService
    participant D as ReportRange
    participant A as AnimalReportSource
    participant P as ProductionReportSource
    participant R as ReportsRepository
    participant DB as PostgreSQL
    U->>C: GET /reports/summary (authorized, validated)
    C->>S: summary(query)
    S->>D: resolve(from, to, now)
    alt Invalid range
        S-->>U: 400
    else Valid range
        par Animal counts
            S->>A: countByType and countByStatus
            A->>DB: Aggregate animal rows
            A-->>S: Counts
        and Production totals
            S->>P: totals(from, to)
            P->>DB: Aggregate by product and unit via repository
            P-->>S: Totals
        and Other aggregates
            S->>R: countFields, plantingsByStatus, harvestTotal, lowStock, tasksByStatus, countOverdueTasks
            R->>DB: Independent aggregate queries
            R-->>S: Counts, quantities and alerts
        end
        S->>S: Assemble summary and format decimal quantities
        S-->>C: SummaryReportDto
        C-->>U: 200
    end
```

Ports are bound to Prisma adapters in production. Promise.all launches independent aggregate calls; grouped branches summarize those calls, not three serial transactions. Only production and harvest totals use the date range; other counts are current-state. No globally consistent snapshot across all indicators is guaranteed.

## 12. SD-11 — Employee task report

```mermaid
sequenceDiagram
    autonumber
    actor U as ADMIN / MANAGER
    participant C as ReportsController
    participant S as ReportsService
    participant R as ReportsRepository
    participant DB as PostgreSQL
    U->>C: GET /reports/tasks (authorized)
    C->>S: employeeTasks()
    S->>S: todayUtc(now)
    S->>R: tasksByEmployee(today)
    R->>DB: Parameterized LEFT JOIN and FILTER aggregates
    DB-->>R: Employee task counts
    R-->>S: Rows
    S->>S: Map employee fields and sum counts
    S-->>C: asOf, employees, totals
    C-->>U: 200
```

All active users (including zero tasks) and inactive users with assigned tasks are included. No date range is applied. Overdue means open and due before today UTC. Empty results return zero totals. FE-08 compared these counts with task data through the live API and checked the reports page in Chromium.

## 13. Source evidence and review

| Diagram | Main backend files (relative to backend/src) |
|---|---|
| SD-01 | auth/auth.controller.ts, auth/auth.service.ts, auth/login-throttler.guard.ts |
| SD-02 | common/auth/jwt-auth.guard.ts, roles.guard.ts, auth-guards.module.ts; app.setup.ts |
| SD-03 | animals/animals.service.ts, animals.repository.ts, domain/animal.ts |
| SD-04 | production/production.service.ts, production.repository.ts, domain/production-strategy.ts, domain/production-strategy.registry.ts; animals/animals.service.ts, animals.repository.ts |
| SD-05/06 | crops/plantings.service.ts, fields.repository.ts, crop-types.repository.ts, plantings.repository.ts, domain/planting-policy.ts; common/archive/archive.ts |
| SD-07 | inventory/inventory.service.ts, inventory.repository.ts, domain/stock-policy.ts |
| SD-08a/b | tasks/tasks.service.ts, tasks.repository.ts, domain/task-access.policy.ts, domain/task-transition.strategy.ts |
| SD-09 | animals/health-records.controller.ts, health-records.service.ts, animals.service.ts, animals.repository.ts |
| SD-10/11 | reports/reports.controller.ts, reports.service.ts, reports.repository.ts, ports/; animals/animal-report.source.ts; production/production-report.source.ts |

The selected workflows cover key security, domain polymorphism, archival, concurrency, transaction and reporting decisions. They are not exhaustive sequence diagrams for every use case. Conditional failure branches sometimes summarize sequential checks; a thrown exception aborts later calls. Unexpected database failures use framework error handling and transactional rollback where applicable, without a claimed custom error code. Review source whenever behavior changes. All 12 sequences rendered locally to SVG. For print, place long flows on separate pages and keep the vector originals available for zoom.


FE-08 evidence: [QA report](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md) records 579 passing automated tests at feature commit `8606c8d`; [merged develop Backend CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487) passed. The documentation audit did not rerun application tests.
