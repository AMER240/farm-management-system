# Database Design

> Status: Draft, based on the current shared Prisma schema in the backend Pull Request stack.  
> Database: PostgreSQL. ORM: Prisma.  
> Scope: One farm per installation.

## 1. Design Overview

The database uses a relational model with UUID primary keys, explicit foreign keys, PostgreSQL enums for controlled states/categories, Decimal columns for measured quantities, and database constraints for important invariants.

The schema is organized around the system's main business areas:

1. Users and task assignment.
2. Livestock, health, and animal production.
3. Fields, crop types, planting cycles, and harvests.
4. Inventory items and stock movement history.

See [ERD](../diagrams/erd/er-diagram.md) for the entity relationship diagram.

## 2. Entities and Responsibilities

| Entity | Responsibility | Important attributes |
|---|---|---|
| User | Application account, role, and activation state | email, fullName, passwordHash, role, isActive |
| Animal | Livestock identity, type, and lifecycle state | tagNumber, type, birthDate, gender, status |
| HealthRecord | A dated health event for an animal | animalId, diagnosis, treatment, recordDate |
| ProductionRecord | A dated milk or egg production entry | animalId, productType, quantity, unit, recordDate |
| Field | A farm field and its area | name, area, location |
| CropType | Reusable crop definition | name, expectedGrowthDays |
| Planting | A crop cycle on a field | fieldId, cropTypeId, plantingDate, expectedHarvestDate, status |
| Harvest | A harvest event within a planting cycle | plantingId, quantity, harvestDate |
| InventoryItem | A material tracked in the farm-wide inventory | name, category, unit, currentQuantity, minQuantity |
| StockMovement | An auditable stock IN/OUT transaction | itemId, type, quantity, balanceAfter, createdById |
| Task | Work assigned to a user | title, assignedToId, createdById, status, priority, dueDate |
| TaskComment | A comment attached to a task | taskId, userId, content |

## 3. Relationships

- Animal 1 — many HealthRecord.
- Animal 1 — many ProductionRecord.
- Field 1 — many Planting.
- CropType 1 — many Planting.
- Planting 1 — many Harvest.
- InventoryItem 1 — many StockMovement.
- User 1 — many StockMovement (creator).
- User 1 — many Task (assignee) and User 1 — many Task (creator).
- Task 1 — many TaskComment.
- User 1 — many TaskComment.

## 4. Data Types and Constraints

### Identifiers
- Main entities use UUID primary keys.
- Foreign keys use UUID columns referencing the related entity.

### Numeric values
- Field area uses `Decimal(10,2)` and represents hectares.
- Harvest quantity uses `Decimal(12,3)` and represents kilograms.
- Animal production quantity uses `Decimal(12,3)`.
- Inventory quantities and stock movement quantities use `Decimal(14,3)`.
- Decimal types avoid floating-point precision problems for recorded quantities.

### Controlled values
- Roles: `ADMIN`, `MANAGER`, `WORKER`.
- Animal types: `COW`, `CHICKEN`, `SHEEP`, `GOAT`.
- Animal gender: `FEMALE`, `MALE`.
- Animal status: `ACTIVE`, `SICK`, `SOLD`, `DECEASED`.
- Product types: `MILK`, `EGGS`.
- Production units: `LITER`, `PIECE`.
- Planting status: `PLANTED`, `GROWING`, `HARVESTED`, `CANCELLED`.
- Inventory categories: `FEED`, `SEED`, `FERTILIZER`, `MEDICINE`, `OTHER`.
- Inventory units: `KG`, `LITER`, `PIECE`.
- Stock movement types: `IN`, `OUT`.
- Task status: `TODO`, `IN_PROGRESS`, `DONE`.
- Task priority: `LOW`, `MEDIUM`, `HIGH`.

### Database-level invariants evidenced in the backend PR stack
- Positive field area and positive crop growth duration.
- Expected harvest date cannot precede planting date.
- Harvest quantity must be positive.
- A field can have at most one active planting cycle (statuses `PLANTED` / `GROWING`) through a partial unique index.
- Inventory quantities cannot be negative and movement quantity must be positive.
- Stock OUT is guarded by an atomic conditional update and movement insertion in a transaction.
- Animal tag number and health diagnosis cannot be blank.
- Production quantity must be positive; product and unit must match; egg quantities must be whole numbers.
- Foreign keys use restrictive deletion for important historical relationships; task comments cascade when a task is deleted.

## 5. Important Transaction and Integrity Rules

### Planting and harvest
A planting cycle belongs to exactly one field and one crop type. A planting cycle may have multiple harvest events. Database uniqueness and transaction/locking logic protect the one-active-cycle-per-field rule under concurrent requests.

### Inventory
The current balance is held in `InventoryItem.currentQuantity`. Each change is represented by a `StockMovement` with its movement type, quantity, resulting balance, reason, and creator. Stock OUT must not reduce the balance below zero. The balance update and movement insert must succeed or fail together.

### Animal production
A production record belongs to one animal. Milk is measured in liters and is supported for cows, sheep, and goats. Eggs are counted as whole pieces and are supported for chickens. Sold or deceased animals cannot receive new production entries.

## 6. Archiving and Deletion: Verification Note

The agreed requirements favor archiving/soft deletion for important records to preserve operational history. However, the current schema in the open PR stack does not define a general `archivedAt` / `isArchived` field on Field, CropType, InventoryItem, HealthRecord, or ProductionRecord. The Animal lifecycle uses `SOLD` and `DECEASED` statuses, and foreign-key restrictions protect linked history.

The current production and health-record API descriptions also include DELETE endpoints. Therefore, the ERD above reflects the schema as it exists in the PR stack; it does not silently assume that every entity already implements the agreed archive policy. This discrepancy should be reconciled during implementation review without introducing unnecessary scope changes.

## 7. Deliberately Out of Scope

The current schema does not introduce:
- Multi-farm tenancy or a Farm table.
- Separate warehouses or inter-warehouse transfers.
- Customer, sales, or slaughter-management entities.
- Wool or meat production.
- Animal/crop image storage.
- Field subdivisions/plots.

These exclusions are consistent with the agreed initial project scope.

## 8. Verification Checklist Before Final Approval

- [ ] Re-fetch the Prisma schema after backend PRs are merged into develop.
- [ ] Confirm all migrations apply successfully to an empty PostgreSQL database.
- [ ] Confirm partial unique and CHECK constraints exist in migrations.
- [ ] Confirm the one-active-planting-per-field rule under concurrent requests.
- [ ] Confirm stock movement and balance updates are atomic.
- [ ] Reconcile the agreed archive policy with actual DELETE/archive endpoints.
- [ ] Regenerate the ERD if entity fields or relations change.

## 9. Source of Truth

The Prisma schema and PostgreSQL migrations are the database implementation sources of truth. This document explains their structure and constraints; it must be updated whenever the schema changes.
