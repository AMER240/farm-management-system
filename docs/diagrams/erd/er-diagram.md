# Database Entity Relationship Diagram (ERD)

> Status: Reviewed schema baseline, pending owner review.
> Source: [Prisma schema at develop c378744](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/prisma/schema.prisma), 2026-12-16.
> Database: PostgreSQL; ORM: Prisma. Includes BE-10 archival migration.

## 1. Complete relationship overview

```mermaid
erDiagram
    Field ||..o{ Planting : fieldId
    CropType ||..o{ Planting : cropTypeId
    Planting ||..o{ Harvest : plantingId
    InventoryItem ||..o{ StockMovement : itemId
    User ||..o{ StockMovement : createdById
    User ||..o{ Task : assignedToId
    User ||..o{ Task : createdById
    Task ||..o{ TaskComment : taskId
    User ||..o{ TaskComment : userId
    Animal ||..o{ HealthRecord : animalId
    Animal ||..o{ ProductionRecord : animalId
```

There are 12 application tables, 11 foreign keys and 12 enum types. The diagram excludes Prisma's internal migration bookkeeping. Crow's-foot notation: each child references exactly one required parent; a parent may have zero or many children. Dashed connectors are non-identifying relationships because each child has its own UUID primary key rather than a parent FK in its PK.

## 2. Detailed attribute diagrams

The following split views preserve the full ERD while keeping each area readable. User appears in the inventory/tasks view only. Types use PostgreSQL-oriented labels; decimal precision and nullability are annotated. PK = primary key, FK = foreign key, UK = unique key. Prisma relation navigation properties are not database columns.

### 2.1 Livestock

```mermaid
erDiagram
    Animal {
        uuid id PK "required"
        text tagNumber UK "required"
        text name "nullable"
        AnimalType type "required"
        date birthDate "required"
        AnimalGender gender "required"
        AnimalStatus status "required"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    HealthRecord {
        uuid id PK "required"
        uuid animalId FK "required"
        text diagnosis "required"
        text treatment "nullable"
        date recordDate "required"
        text notes "nullable"
        timestamp archivedAt "nullable"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    ProductionRecord {
        uuid id PK "required"
        uuid animalId FK "required"
        ProductType productType "required"
        decimal quantity "required; precision 12,3"
        ProductionUnit unit "required"
        date recordDate "required"
        text notes "nullable"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    Animal ||..o{ HealthRecord : animalId
    Animal ||..o{ ProductionRecord : animalId
```

### 2.2 Crops

```mermaid
erDiagram
    Field {
        uuid id PK "required"
        text name UK "required"
        decimal area "required; precision 10,2"
        text location "nullable"
        timestamp archivedAt "nullable"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    CropType {
        uuid id PK "required"
        text name UK "required"
        integer expectedGrowthDays "required"
        timestamp archivedAt "nullable"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    Planting {
        uuid id PK "required"
        uuid fieldId FK "required"
        uuid cropTypeId FK "required"
        date plantingDate "required"
        date expectedHarvestDate "required"
        PlantingStatus status "required"
        text notes "nullable"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    Harvest {
        uuid id PK "required"
        uuid plantingId FK "required"
        decimal quantity "required; precision 12,3"
        date harvestDate "required"
        text notes "nullable"
        timestamp createdAt "required"
    }
    Field ||..o{ Planting : fieldId
    CropType ||..o{ Planting : cropTypeId
    Planting ||..o{ Harvest : plantingId
```

### 2.3 Inventory, users and tasks

```mermaid
erDiagram
    User {
        uuid id PK "required"
        text email UK "required"
        text fullName "required"
        text passwordHash "required"
        Role role "required"
        boolean isActive "required"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    InventoryItem {
        uuid id PK "required"
        text name UK "required"
        InventoryCategory category "required"
        InventoryUnit unit "required"
        decimal minQuantity "required; precision 14,3"
        decimal currentQuantity "required; precision 14,3"
        timestamp archivedAt "nullable"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    StockMovement {
        uuid id PK "required"
        uuid itemId FK "required"
        StockMovementType type "required"
        decimal quantity "required; precision 14,3"
        decimal balanceAfter "required; precision 14,3"
        text reason "required"
        uuid createdById FK "required"
        timestamp createdAt "required"
    }
    Task {
        uuid id PK "required"
        text title "required"
        text description "nullable"
        uuid assignedToId FK "required"
        uuid createdById FK "required"
        TaskStatus status "required"
        TaskPriority priority "required"
        date dueDate "nullable"
        timestamp completedAt "nullable"
        timestamp createdAt "required"
        timestamp updatedAt "required"
    }
    TaskComment {
        uuid id PK "required"
        uuid taskId FK "required"
        uuid userId FK "required"
        text content "required"
        timestamp createdAt "required"
    }
    InventoryItem ||..o{ StockMovement : itemId
    User ||..o{ StockMovement : createdById
    User ||..o{ Task : assignedToId
    User ||..o{ Task : createdById
    Task ||..o{ TaskComment : taskId
    User ||..o{ TaskComment : userId
```

## 3. Complete foreign key reference

| Child column | Parent column | Parent to child | Child to parent | ON DELETE | ON UPDATE |
|---|---|---|---|---|---|
| Planting.fieldId | Field.id | 0..* | 1 | RESTRICT | CASCADE |
| Planting.cropTypeId | CropType.id | 0..* | 1 | RESTRICT | CASCADE |
| Harvest.plantingId | Planting.id | 0..* | 1 | RESTRICT | CASCADE |
| StockMovement.itemId | InventoryItem.id | 0..* | 1 | RESTRICT | CASCADE |
| StockMovement.createdById | User.id | 0..* | 1 | RESTRICT | CASCADE |
| Task.assignedToId | User.id | 0..* | 1 | RESTRICT | CASCADE |
| Task.createdById | User.id | 0..* | 1 | RESTRICT | CASCADE |
| TaskComment.taskId | Task.id | 0..* | 1 | CASCADE | CASCADE |
| TaskComment.userId | User.id | 0..* | 1 | RESTRICT | CASCADE |
| HealthRecord.animalId | Animal.id | 0..* | 1 | RESTRICT | CASCADE |
| ProductionRecord.animalId | Animal.id | 0..* | 1 | RESTRICT | CASCADE |

Task.createdById and Task.assignedToId are separate relationships to User, not a many-to-many assignment table. A task has one creator and one assignee. A user can be both. Planting connects Field and CropType over time; its own attributes distinguish planting cycles. There are no direct Harvest-to-Field or Harvest-to-CropType foreign keys.

## 4. Modeling rules not expressed by cardinality alone

- A field can have many historical plantings but at most one PLANTED/GROWING planting. This is a partial unique SQL index on fieldId, not a 1:1 relationship.
- A planting may have multiple harvests. The application rejects cancelled cycles and archived fields. After the first harvest, a newer non-cancelled planting on that field blocks further entries.
- HealthRecord, Field, CropType and InventoryItem have nullable archivedAt columns. Null means active. Animal instead uses terminal SOLD/DECEASED states.
- isArchived, isLowStock, isOverdue, harvestCount and report totals are derived API values, not physical columns.
- TaskComment has ON DELETE CASCADE from Task in the database, but no task deletion API is currently exposed.
- StockMovement records current balance changes; inventory unit is on InventoryItem. Production and harvest do not automatically create stock movements.
- There is no Farm, Warehouse, Report, Dashboard, separate Role table or general activity-log table.

See [database design](../../architecture/database-design.md) for constraints, defaults, indexes and transaction semantics. All four Mermaid views rendered locally to SVG. This ERD describes source-defined structure, not a live database introspection or a UML class diagram.

FE-08 did not change the Prisma schema or migrations. Task locking and low-stock filtering are application/query behavior, not new ER relationships.
