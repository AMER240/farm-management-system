# Database ERD

> Status: Draft ERD derived from the shared Prisma schema in the current backend Pull Request stack.  
> Schema source: `backend/prisma/schema.prisma` on `feature/backend-be04-animal-production`.  
> Database: PostgreSQL. ORM: Prisma.

## Entity Relationship Diagram

```mermaid
erDiagram
    USER {
        uuid id PK
        string email UK
        string fullName
        string passwordHash
        enum role
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }

    ANIMAL {
        uuid id PK
        string tagNumber UK
        string name
        enum type
        date birthDate
        enum gender
        enum status
        datetime createdAt
        datetime updatedAt
    }

    HEALTH_RECORD {
        uuid id PK
        uuid animalId FK
        string diagnosis
        string treatment
        date recordDate
        string notes
        datetime createdAt
        datetime updatedAt
    }

    PRODUCTION_RECORD {
        uuid id PK
        uuid animalId FK
        enum productType
        decimal quantity
        enum unit
        date recordDate
        string notes
        datetime createdAt
        datetime updatedAt
    }

    FIELD {
        uuid id PK
        string name UK
        decimal area
        string location
        datetime createdAt
        datetime updatedAt
    }

    CROP_TYPE {
        uuid id PK
        string name UK
        int expectedGrowthDays
        datetime createdAt
        datetime updatedAt
    }

    PLANTING {
        uuid id PK
        uuid fieldId FK
        uuid cropTypeId FK
        date plantingDate
        date expectedHarvestDate
        enum status
        string notes
        datetime createdAt
        datetime updatedAt
    }

    HARVEST {
        uuid id PK
        uuid plantingId FK
        decimal quantity
        date harvestDate
        string notes
        datetime createdAt
    }

    INVENTORY_ITEM {
        uuid id PK
        string name UK
        enum category
        enum unit
        decimal minQuantity
        decimal currentQuantity
        datetime createdAt
        datetime updatedAt
    }

    STOCK_MOVEMENT {
        uuid id PK
        uuid itemId FK
        enum type
        decimal quantity
        decimal balanceAfter
        string reason
        uuid createdById FK
        datetime createdAt
    }

    TASK {
        uuid id PK
        string title
        string description
        uuid assignedToId FK
        uuid createdById FK
        enum status
        enum priority
        date dueDate
        datetime completedAt
        datetime createdAt
        datetime updatedAt
    }

    TASK_COMMENT {
        uuid id PK
        uuid taskId FK
        uuid userId FK
        string content
        datetime createdAt
    }

    ANIMAL ||--o{ HEALTH_RECORD : has
    ANIMAL ||--o{ PRODUCTION_RECORD : produces
    FIELD ||--o{ PLANTING : contains_history
    CROP_TYPE ||--o{ PLANTING : selected_for
    PLANTING ||--o{ HARVEST : has
    INVENTORY_ITEM ||--o{ STOCK_MOVEMENT : records
    USER ||--o{ STOCK_MOVEMENT : creates
    USER ||--o{ TASK : assigned_to
    USER ||--o{ TASK : creates
    TASK ||--o{ TASK_COMMENT : has
    USER ||--o{ TASK_COMMENT : writes
```

## Relationship Summary

| Parent | Child | Cardinality | Meaning |
|---|---|---|---|
| Animal | HealthRecord | 1 : many | An animal can have multiple health events. |
| Animal | ProductionRecord | 1 : many | An animal can have multiple milk/egg production entries. |
| Field | Planting | 1 : many | A field has planting-cycle history over time. |
| CropType | Planting | 1 : many | A crop type can be used in many planting cycles. |
| Planting | Harvest | 1 : many | One planting cycle can have multiple harvest events. |
| InventoryItem | StockMovement | 1 : many | Each stock movement belongs to one inventory item. |
| User | StockMovement | 1 : many | Each movement records the user who created it. |
| User | Task (assignee) | 1 : many | A user can be assigned multiple tasks. |
| User | Task (creator) | 1 : many | A user can create multiple tasks. |
| Task | TaskComment | 1 : many | A task can have multiple comments. |
| User | TaskComment | 1 : many | A user can write multiple comments. |

## Important Modeling Notes

- `Planting` is the cycle entity between `Field` and `CropType`; harvests belong to a planting cycle, not directly to a field or crop type.
- Multiple harvests are represented by multiple `Harvest` rows with the same `plantingId`.
- One active planting per field is a conditional database rule implemented through a PostgreSQL partial unique index; it is not represented by a simple Prisma relation.
- Inventory quantity is stored on `InventoryItem` and reconciled with the `StockMovement` ledger.
- `StockMovement` rows are intended as immutable history; corrections should be represented by compensating movements.
- Animal production is currently limited to `MILK` / `LITER` and `EGGS` / `PIECE`.
- The current schema represents one farm per installation; it has no `Farm` tenant table.
- UUID primary keys are used across the main entities.

## Source and Status

This diagram follows the Prisma schema found in the open backend PR stack. It should be checked again against the final merged schema before being labeled final. It describes implemented/proposed database structure, not additional requirements that are absent from the schema.
