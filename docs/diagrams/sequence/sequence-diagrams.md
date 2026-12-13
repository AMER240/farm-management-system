# UML Sequence Diagrams

> Status: Draft derived from the current backend PR source files.  
> These diagrams show the implemented backend interaction order, including validation, repository calls, and transaction boundaries.  
> Authentication/role guards run before controller methods are invoked.

## 1. Register an Animal

**Endpoint:** `POST /animals`  
**Allowed roles:** `ADMIN`, `MANAGER` (`MANAGE_ROLES`).

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Guard as NestJS Auth / Roles Guards
    participant Controller as AnimalsController
    participant Service as AnimalsService
    participant Domain as Animal (static rules)
    participant Repository as AnimalsRepository
    participant DB as PostgreSQL via Prisma

    User->>Guard: POST /animals + JWT + CreateAnimalDto
    Guard->>Guard: Validate JWT and MANAGE_ROLES
    alt Unauthorized or forbidden
        Guard-->>User: 401 / 403
    else Authorized
        Guard->>Controller: Invoke create(dto)
        Controller->>Service: create(dto)
        Service->>Service: parseDateOnly(dto.birthDate)
        Service->>Domain: assertValidBirthDate(birthDate, todayUtc)
        alt Birth date is in the future
            Domain-->>Service: BadRequestException
            Service-->>User: 400 Bad Request
        else Valid birth date
            Service->>Repository: create(animal data)
            Repository->>DB: INSERT Animal
            alt Duplicate tagNumber
                DB-->>Repository: Unique constraint error (P2002)
                Repository-->>Service: Error
                Service->>Service: rethrowUnique(...)
                Service-->>User: 409 Conflict
            else Insert successful
                DB-->>Repository: Created Animal row
                Repository-->>Service: Animal row
                Service->>Domain: Animal.fromPersistence(row)
                Service->>Service: toAnimalResponse(domain object)
                Service-->>Controller: AnimalResponseDto
                Controller-->>User: 201 Created
            end
        end
    end
```

**Implementation notes**
- The controller delegates directly to `AnimalsService.create`.
- Birth-date validation is a static domain rule: `Animal.assertValidBirthDate`.
- The service calls `AnimalsRepository.create`; it does not instantiate a mutable Animal before insertion.
- The Prisma unique constraint is the final protection for duplicate `tagNumber`; the service maps that error to a conflict response.
- New animals receive the database default status (`ACTIVE`).

## 2. Record Animal Production

**Endpoint:** `POST /animals/:animalId/production-records`  
**Allowed roles:** `ADMIN`, `MANAGER` (`MANAGE_ROLES`).

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Guard as NestJS Auth / Roles Guards
    participant Controller as ProductionController
    participant Service as ProductionService
    participant AnimalsService
    participant Animal as Animal Domain Object
    participant Policy as ProductionPolicy
    participant Registry as ProductionStrategyRegistry
    participant Strategy as ProductionStrategy
    participant Repository as ProductionRepository
    participant DB as PostgreSQL via Prisma

    User->>Guard: POST production record + JWT
    Guard->>Guard: Validate JWT and MANAGE_ROLES
    alt Unauthorized or forbidden
        Guard-->>User: 401 / 403
    else Authorized
        Guard->>Controller: Invoke create(animalId, dto)
        Controller->>Service: create(animalId, dto)
        Service->>AnimalsService: getDomainAnimal(animalId)
        AnimalsService->>AnimalsService: repo.findById(animalId)
        AnimalsService->>DB: SELECT Animal
        alt Animal does not exist
            DB-->>AnimalsService: null
            AnimalsService-->>Service: 404 Not Found
            Service-->>User: 404 Not Found
        else Animal exists
            DB-->>AnimalsService: Animal row
            AnimalsService->>Animal: fromPersistence(row)
            AnimalsService-->>Service: Animal domain object
            Service->>Policy: assertCanProduce(animal)
            alt Animal is SOLD or DECEASED
                Policy-->>Service: ConflictException
                Service-->>User: 409 Conflict
            else Animal can receive new records
                Service->>Service: parseDateOnly(dto.recordDate)
                Service->>Service: Create Prisma.Decimal(dto.quantity)
                Service->>Animal: assertValidRecordDate(recordDate, todayUtc)
                alt Date before birth or in the future
                    Animal-->>Service: BadRequestException
                    Service-->>User: 400 Bad Request
                else Valid record date
                    Service->>Registry: forProduct(dto.productType)
                    Registry-->>Service: Matching strategy
                    Service->>Strategy: validate(animal.type, quantity, dto.unit)
                    alt Wrong species, unit, or quantity
                        Strategy-->>Service: BadRequestException
                        Service-->>User: 400 Bad Request
                    else Valid production data
                        Service->>Repository: create(record data)
                        Repository->>DB: INSERT ProductionRecord
                        DB-->>Repository: Created record
                        Repository-->>Service: Production record
                        Service->>Service: toProductionResponse(record)
                        Service-->>Controller: ProductionRecordResponseDto
                        Controller-->>User: 201 Created
                    end
                end
            end
        end
    end
```

**Implementation notes**
- The animal is loaded through `AnimalsService.getDomainAnimal`, so the production module reuses the animal domain rules.
- `ProductionPolicy.assertCanProduce` blocks new production for archived animals.
- `ProductionStrategyRegistry` chooses a strategy by product type:
  - `MILK`: cows, sheep, goats; unit `LITER`.
  - `EGGS`: chickens; unit `PIECE`, whole numbers only.
- The strategy validates product/species compatibility, unit, and quantity before persistence.

## 3. Create a Planting Cycle

**Endpoint:** `POST /plantings`  
**Allowed roles:** `ADMIN`, `MANAGER` (`MANAGE_ROLES`).

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Guard as NestJS Auth / Roles Guards
    participant Controller as PlantingsController
    participant Service as PlantingsService
    participant Prisma as PrismaService
    participant Fields as FieldsRepository
    participant CropTypes as CropTypesRepository
    participant Plantings as PlantingsRepository
    participant Policy as PlantingPolicy
    participant DB as PostgreSQL

    User->>Guard: POST /plantings + JWT + CreatePlantingDto
    Guard->>Guard: Validate JWT and MANAGE_ROLES
    alt Unauthorized or forbidden
        Guard-->>User: 401 / 403
    else Authorized
        Guard->>Controller: Invoke create(dto)
        Controller->>Service: create(dto)
        Service->>Service: parseDateOnly(dto.plantingDate)
        Service->>Prisma: $transaction(callback)
        Prisma->>DB: BEGIN
        Service->>Fields: lockForUpdate(tx, fieldId)
        Fields->>DB: SELECT Field FOR UPDATE
        alt Field does not exist
            DB-->>Fields: No row
            Fields-->>Service: false
            Service-->>Prisma: Throw 404
            Prisma->>DB: ROLLBACK
            Service-->>User: 404 Not Found
        else Field locked
            DB-->>Fields: Field row
            Fields-->>Service: true
            Service->>CropTypes: findById(cropTypeId, tx)
            CropTypes->>DB: SELECT CropType
            alt Crop type does not exist
                DB-->>CropTypes: null
                CropTypes-->>Service: null
                Service-->>Prisma: Throw 404
                Prisma->>DB: ROLLBACK
                Service-->>User: 404 Not Found
            else Crop type exists
                DB-->>CropTypes: CropType row
                CropTypes-->>Service: CropType
                Service->>Policy: resolveExpectedHarvestDate(...)
                Policy-->>Service: Expected harvest date
                Service->>Plantings: findActiveOnField(tx, fieldId)
                Plantings->>DB: SELECT active PLANTED/GROWING cycle
                alt Active cycle already exists
                    DB-->>Plantings: Existing planting
                    Plantings-->>Service: Existing planting
                    Service-->>Prisma: Throw 409
                    Prisma->>DB: ROLLBACK
                    Service-->>User: 409 Conflict
                else No active cycle
                    Plantings-->>Service: null
                    Service->>Plantings: previousCycleBound(tx, fieldId)
                    Plantings->>DB: Aggregate previous planting/harvest dates
                    DB-->>Plantings: Latest previous cycle date or null
                    Plantings-->>Service: Previous cycle bound
                    Service->>Policy: assertStartsAfterPreviousCycle(...)
                    alt Planting date overlaps previous cycle
                        Policy-->>Service: ConflictException
                        Service-->>Prisma: Throw 409
                        Prisma->>DB: ROLLBACK
                        Service-->>User: 409 Conflict
                    else Date is valid
                        Service->>Plantings: create(tx, planting data)
                        Plantings->>DB: INSERT Planting
                        DB-->>Plantings: Created planting
                        Plantings-->>Service: Created planting
                        Service-->>Prisma: Return created planting
                        Prisma->>DB: COMMIT
                        Service->>Service: toPlantingResponse(...)
                        Service-->>Controller: PlantingResponseDto
                        Controller-->>User: 201 Created
                    end
                end
            end
        end
    end
```

**Implementation notes**
- The field row is locked with `SELECT ... FOR UPDATE` inside the transaction to serialize planting/harvest writes for that field.
- The service verifies the field and crop type, derives or validates the expected harvest date, checks for an active cycle, and checks the previous cycle's date boundary.
- The partial unique index provides an additional database-level guard against concurrent active plantings.
- The planting row is created in the same transaction as the checks; failures roll back the transaction.

## 4. Record a Harvest

**Endpoint:** `POST /plantings/:id/harvests`  
**Allowed roles:** `ADMIN`, `MANAGER` (`MANAGE_ROLES`).

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Guard as NestJS Auth / Roles Guards
    participant Controller as PlantingsController
    participant Service as PlantingsService
    participant Prisma as PrismaService
    participant Fields as FieldsRepository
    participant Plantings as PlantingsRepository
    participant Policy as PlantingPolicy
    participant DB as PostgreSQL

    User->>Guard: POST /plantings/:id/harvests + JWT
    Guard->>Guard: Validate JWT and MANAGE_ROLES
    alt Unauthorized or forbidden
        Guard-->>User: 401 / 403
    else Authorized
        Guard->>Controller: Invoke createHarvest(id, dto)
        Controller->>Service: createHarvest(plantingId, dto)
        Service->>Service: parseDateOnly(dto.harvestDate)
        Service->>Prisma: $transaction(callback)
        Prisma->>DB: BEGIN
        Service->>Plantings: findPlain(plantingId, tx)
        Plantings->>DB: SELECT Planting
        alt Planting not found
            DB-->>Plantings: null
            Plantings-->>Service: null
            Service-->>Prisma: Throw 404
            Prisma->>DB: ROLLBACK
            Service-->>User: 404 Not Found
        else Planting found
            DB-->>Plantings: Planting row
            Plantings-->>Service: Planting
            Service->>Fields: lockForUpdate(tx, fieldId)
            Fields->>DB: SELECT Field FOR UPDATE
            DB-->>Fields: Locked field
            Fields-->>Service: true
            Note over Service,Plantings: Re-read planting after acquiring the field lock
            Service->>Plantings: findPlain(plantingId, tx)
            Plantings->>DB: SELECT Planting again
            DB-->>Plantings: Current planting state
            Plantings-->>Service: Current planting
            Service->>Plantings: hasNextPlanting(tx, planting)
            Plantings->>DB: COUNT newer non-cancelled cycles
            DB-->>Plantings: true / false
            Plantings-->>Service: hasNextPlanting
            Service->>Policy: assertCanRecordHarvest(status, hasNextPlanting)
            alt Cancelled or closed by a newer planting
                Policy-->>Service: ConflictException
                Service-->>Prisma: Throw 409
                Prisma->>DB: ROLLBACK
                Service-->>User: 409 Conflict
            else Harvest is allowed
                Service->>Policy: assertHarvestDate(date, plantingDate, today)
                alt Harvest date invalid
                    Policy-->>Service: BadRequestException
                    Service-->>Prisma: Throw 400
                    Prisma->>DB: ROLLBACK
                    Service-->>User: 400 Bad Request
                else Valid harvest date
                    opt Planting is PLANTED or GROWING
                        Service->>Policy: statusAfterHarvest()
                        Policy-->>Service: HARVESTED
                        Service->>Plantings: update(tx, plantingId, status HARVESTED)
                        Plantings->>DB: UPDATE Planting
                        DB-->>Plantings: Updated planting
                        Plantings-->>Service: Updated planting
                    end
                    Service->>Plantings: createHarvest(tx, harvest data)
                    Plantings->>DB: INSERT Harvest
                    DB-->>Plantings: Created harvest
                    Plantings-->>Service: Harvest
                    Service-->>Prisma: Return harvest
                    Prisma->>DB: COMMIT
                    Service->>Service: toHarvestResponse(harvest)
                    Service-->>Controller: HarvestResponseDto
                    Controller-->>User: 201 Created
                end
            end
        end
    end
```

**Implementation notes**
- The field row is locked first, then the planting is re-read to observe the latest state after any concurrent operation.
- Cancelled cycles cannot be harvested. A harvested cycle can receive additional harvest records only while no newer planting exists on the same field.
- The first harvest changes an active planting status to `HARVESTED`; subsequent harvests for that cycle do not change the status again.
- Status update and harvest insertion happen in one transaction, so both succeed or both roll back.

## 5. Design Observations

1. **Controller / Service separation:** Controllers define HTTP routes and role metadata; services coordinate use cases and return response DTOs.
2. **Domain rules:** Animal, production, and planting rules are invoked by services before persistence.
3. **Repository responsibility:** Repository classes encapsulate Prisma queries and writes. Some modules use repository interfaces; the crops module currently injects concrete repository classes.
4. **Transaction boundaries:** Planting creation and harvest recording use explicit Prisma transactions. Animal registration and production creation use repository writes after validation; these flows are not wrapped in an explicit multi-write transaction in the reviewed service methods.
5. **Authorization:** Role guards execute before the controller method. The sequence diagrams show this boundary but do not reproduce JWT internals.

## 6. Source Files Reviewed

- `backend/src/animals/animals.controller.ts`
- `backend/src/animals/animals.service.ts`
- `backend/src/animals/animals.repository.ts`
- `backend/src/animals/domain/animal.ts`
- `backend/src/production/production.controller.ts`
- `backend/src/production/production.service.ts`
- `backend/src/production/production.repository.ts`
- `backend/src/production/domain/production-policy.ts`
- `backend/src/production/domain/production-strategy.registry.ts`
- `backend/src/crops/plantings.controller.ts`
- `backend/src/crops/plantings.service.ts`
- `backend/src/crops/plantings.repository.ts`
- `backend/src/crops/fields.repository.ts`
- `backend/src/crops/domain/planting-policy.ts`

The diagrams are based on the reviewed backend PR branches, not a claim that all corresponding code has already been merged into `develop`. Re-verify after integration before marking this documentation final.
