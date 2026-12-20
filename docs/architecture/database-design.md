# Database Design

> Status: Reviewed implementation baseline, pending academic review; FE-08 merged.
> Source: develop at c378744bb3bcdbbb8d0fdd075223365a4447f95c (2026-12-16).
> Database: PostgreSQL; ORM: Prisma. One farm per installation.
> Companion: [Entity Relationship Diagram](../diagrams/erd/er-diagram.md).
> Requirements: [revised System Analysis, PR #27](https://github.com/AMER240/farm-management-system/pull/27); [architecture PR #35](https://github.com/AMER240/farm-management-system/pull/35). Both pending review.

## 1. Design and scope

The shared relational model has 12 application tables, 96 scalar columns, 11 foreign keys, 12 enum types and four SQL migrations. Every table has its own UUID primary key; all 11 foreign keys are required UUID columns. Prisma's internal migration bookkeeping is excluded from these counts. There is no separate database per module.

Relational modeling fits the farm's parent/child histories and local transactions. PostgreSQL constraints protect identifiers, foreign keys, quantities and active planting uniqueness. Prisma provides typed access, migrations and transaction APIs; raw parameterized SQL handles selected locking, conditional updates and aggregate queries.

## 2. Entity catalogue

| Table | Purpose | Requirement |
|---|---|---|
| User | Identity, credentials, role, activation | FR-01/02 |
| Animal | Livestock identity and status | FR-03 |
| HealthRecord | Dated diagnosis, treatment, notes and archival state | FR-04 |
| ProductionRecord | Dated milk/egg quantity and unit | FR-05 |
| Field | Named field, area, optional location, archival state | FR-06 |
| CropType | Named crop, expected growth days, archival state | FR-06 |
| Planting | Field/crop cycle and dates/status | FR-07 |
| Harvest | Harvest event linked to a cycle | FR-07 |
| InventoryItem | Catalogue, unit, minimum and current balance, archival state | FR-08 |
| StockMovement | Immutable movement, actor and balance after movement | FR-08 |
| Task | Work, creator, assignee, priority, status and dates | FR-09 |
| TaskComment | Comment content, task and author | FR-09 |

FR-10 reports are derived from these tables; no report or dashboard persistence table exists. All scalar attributes and relationships appear in the companion ERD.

## 3. Types, defaults and controlled values

- UUID ids use Prisma @default(uuid()); the reviewed SQL does not declare a database-side UUID default. Prisma also manages @updatedAt; it is not a database trigger.
- Text fields map to TEXT. Field area: DECIMAL(10,2), hectares. Harvest and production quantity: DECIMAL(12,3). Inventory minQuantity/currentQuantity and movement quantity/balanceAfter: DECIMAL(14,3).
- Business dates (birthDate, recordDate, plantingDate, expectedHarvestDate, harvestDate, dueDate) map to DATE. Creation/update, completion and archival timestamps map to TIMESTAMP(3) without time zone. Application date-only rules use UTC.
- createdAt defaults to CURRENT_TIMESTAMP. updatedAt exists on mutable catalogue/record/task/account tables, not Harvest, StockMovement or TaskComment.
- Default values: User.role WORKER and isActive true; Animal.status ACTIVE; Planting.status PLANTED; Task.status TODO and priority MEDIUM; inventory minimum/current quantity zero. Nullable archivedAt starts null. Nullable optional attributes are marked in the ERD.
- Password hashes are stored, not plaintext passwords. API mappers exclude hashes from responses. Email normalization and tag uppercase normalization occur at application boundaries; database uniqueness is on stored values.

| PostgreSQL enum | Values |
|---|---|
| Role | ADMIN, MANAGER, WORKER |
| PlantingStatus | PLANTED, GROWING, HARVESTED, CANCELLED |
| InventoryCategory | FEED, SEED, FERTILIZER, MEDICINE, OTHER |
| InventoryUnit | KG, LITER, PIECE |
| StockMovementType | IN, OUT |
| TaskStatus | TODO, IN_PROGRESS, DONE |
| TaskPriority | LOW, MEDIUM, HIGH |
| AnimalType | COW, CHICKEN, SHEEP, GOAT |
| AnimalGender | FEMALE, MALE |
| AnimalStatus | ACTIVE, SICK, SOLD, DECEASED |
| ProductType | MILK, EGGS |
| ProductionUnit | LITER, PIECE |

## 4. Database constraints (actual migration SQL)

The following 13 CHECK constraints are present, in addition to NOT NULL, primary keys, foreign keys and enum constraints.

| Table | Constraint name | SQL predicate |
|---|---|---|
| Field | Field_area_positive | `("area" > 0)` |
| CropType | CropType_expectedGrowthDays_positive | `("expectedGrowthDays" > 0)` |
| Planting | Planting_expected_after_planting | `("expectedHarvestDate" >= "plantingDate")` |
| Harvest | Harvest_quantity_positive | `("quantity" > 0)` |
| InventoryItem | InventoryItem_minQuantity_non_negative | `("minQuantity" >= 0)` |
| InventoryItem | InventoryItem_currentQuantity_non_negative | `("currentQuantity" >= 0)` |
| StockMovement | StockMovement_quantity_positive | `("quantity" > 0)` |
| StockMovement | StockMovement_balanceAfter_non_negative | `("balanceAfter" >= 0)` |
| Animal | Animal_tagNumber_not_blank | `(char_length(btrim("tagNumber")) > 0)` |
| HealthRecord | HealthRecord_diagnosis_not_blank | `(char_length(btrim("diagnosis")) > 0)` |
| ProductionRecord | ProductionRecord_quantity_positive | `("quantity" > 0)` |
| ProductionRecord | ProductionRecord_unit_matches_product | `(("productType" = 'MILK' AND "unit" = 'LITER') OR ("productType" = 'EGGS' AND "unit" = 'PIECE'))` |
| ProductionRecord | ProductionRecord_eggs_whole | `("productType" <> 'EGGS' OR "quantity" = TRUNC("quantity"))` |

A separate partial unique index protects active plantings:

```sql
CREATE UNIQUE INDEX "Planting_one_active_per_field"
  ON "Planting"("fieldId")
  WHERE "status" IN ('PLANTED', 'GROWING');
```

This allows multiple historical cycles but rejects concurrent attempts to create two active cycles. It is not a global unique constraint on fieldId.

Unique business keys: User.email, Animal.tagNumber, Field.name, CropType.name, InventoryItem.name. They remain reserved for archived catalogue rows. Every FK uses ON UPDATE CASCADE. Ten use ON DELETE RESTRICT; TaskComment.taskId uses ON DELETE CASCADE. Restrict only prevents removal of referenced parents, not arbitrary deletion of unreferenced rows. The API enforces its own no-delete lifecycle. See the ERD's full FK table.

## 5. Index catalogue

The migrations create 31 explicit non-primary-key indexes, including five business-key unique indexes and the partial unique active-planting index. Primary keys additionally have their PostgreSQL backing indexes. Indexes support lookup, filtering, grouping and historical traversal; no query-plan or performance benchmark is claimed.

| Table | Index | Columns | Kind |
|---|---|---|---|
| User | User_email_key | email | Unique |
| Field | Field_name_key | name | Unique |
| CropType | CropType_name_key | name | Unique |
| Planting | Planting_fieldId_idx | fieldId | Non-unique |
| Planting | Planting_cropTypeId_idx | cropTypeId | Non-unique |
| Planting | Planting_status_idx | status | Non-unique |
| Planting | Planting_plantingDate_idx | plantingDate | Non-unique |
| Harvest | Harvest_plantingId_idx | plantingId | Non-unique |
| Harvest | Harvest_harvestDate_idx | harvestDate | Non-unique |
| InventoryItem | InventoryItem_name_key | name | Unique |
| InventoryItem | InventoryItem_category_idx | category | Non-unique |
| StockMovement | StockMovement_itemId_createdAt_idx | itemId, createdAt | Non-unique |
| StockMovement | StockMovement_createdById_idx | createdById | Non-unique |
| StockMovement | StockMovement_type_idx | type | Non-unique |
| Task | Task_assignedToId_idx | assignedToId | Non-unique |
| Task | Task_createdById_idx | createdById | Non-unique |
| Task | Task_status_idx | status | Non-unique |
| Task | Task_priority_idx | priority | Non-unique |
| Task | Task_dueDate_idx | dueDate | Non-unique |
| TaskComment | TaskComment_taskId_createdAt_idx | taskId, createdAt | Non-unique |
| TaskComment | TaskComment_userId_idx | userId | Non-unique |
| Planting | Planting_one_active_per_field | fieldId | Partial unique |
| Animal | Animal_tagNumber_key | tagNumber | Unique |
| Animal | Animal_type_idx | type | Non-unique |
| Animal | Animal_status_idx | status | Non-unique |
| HealthRecord | HealthRecord_animalId_recordDate_idx | animalId, recordDate | Non-unique |
| ProductionRecord | ProductionRecord_animalId_recordDate_idx | animalId, recordDate | Non-unique |
| ProductionRecord | ProductionRecord_recordDate_idx | recordDate | Non-unique |
| CropType | CropType_archivedAt_idx | archivedAt | Non-unique |
| Field | Field_archivedAt_idx | archivedAt | Non-unique |
| InventoryItem | InventoryItem_archivedAt_idx | archivedAt | Non-unique |

HealthRecord has a composite (animalId, recordDate) index, but no standalone archivedAt index. BE-10 adds standalone archival indexes only for Field, CropType and InventoryItem. Do not infer an index from the presence of an archive column.

## 6. Application-level rules and transaction boundaries

| Workflow | Database mechanism | Application responsibility |
|---|---|---|
| Animal lifecycle and record dates | Animal row lock; transactional writes; FK | Animal domain rules, valid dates, terminal status and species correction checks |
| Production | Quantity/unit/whole-egg CHECKs and animal FK | Species/product validation, animal status, date bounds, authorized corrections/deletion |
| Field planting | Partial unique index; field lock; crop type shared lock | Archive eligibility, date ordering, one active cycle, conflict responses |
| Harvest | Positive quantity CHECK, FK, transaction | Date bounds, first harvest closes cycle, reject cancelled cycles and additional harvests if a newer non-cancelled cycle exists on the field |
| Inventory movement | Item lock, conditional balance update, CHECKs and transaction | Positive amount, unit precision, archive checks, immutable ledger; correction by inverse movement |
| Task status and comments | Task row locked FOR UPDATE inside the transaction, FK | Check current ownership for both writes. Check the transition and set or clear completedAt only for status changes. |
| Account changes | Unique email and a transaction using a SHARE ROW EXCLUSIVE table lock on User | Prevent last active admin deactivation/demotion |

SQL does not independently enforce all application invariants: e.g. species/product compatibility across tables, whole-piece inventory quantities, immutable movement history, archived-parent write restrictions, task ownership and lifecycle transitions. Avoid presenting those as CHECK constraints. Health and production writes serialize with lifecycle changes through `SELECT ... FOR UPDATE` on the parent animal. Planting creation takes `FOR UPDATE` on the field and `FOR SHARE` on the crop type. The latter allows concurrent readers while blocking a conflicting archive update. Inventory balance and ledger insertion commit or roll back together. Task status and comment writes lock the Task row in a transaction, then validate current ownership and transition (status only), and mutate within that transaction. Reassignment updates serialize on the same row.

## 7. Archiving and retention (BE-10)

| Resource | Mechanism | Retention behavior |
|---|---|---|
| Animal | SOLD/DECEASED terminal status | No restore or new records; existing history remains readable/correctable per record rules |
| HealthRecord | archivedAt nullable timestamp | Archive/restore; no physical API delete; legacy DELETE archives |
| Field | archivedAt nullable timestamp | Preserve planting history; active cycle prevents archive; archived field blocks new planting/harvest |
| CropType | archivedAt nullable timestamp | Preserve references; block new plantings; existing cycles continue |
| InventoryItem | archivedAt nullable timestamp | Preserve stock ledger; block new movements; excluded from low-stock alerts |
| User | isActive boolean | Retain historical references; no login when inactive |
| ProductionRecord | No archive column | Authorized permanent deletion for correction, per D-02 |
| StockMovement | No archive column | Immutable through application workflow; compensating movement for corrections |

Archive/restore of the four BE-10 resources is idempotent. List filters default to active rows, allow archived-only and all. Computed isArchived is not a stored column. The migration adds four nullable columns without deleting historical data or rewriting foreign keys. No generic archive field exists on every table.

## 8. Normalization and deliberate redundancy

Entities separate reusable catalogues (CropType, InventoryItem) from historical events (Planting, Harvest, StockMovement, health and production). Repeated operational events are separate rows, rather than repeated columns or arrays. User references preserve task creator and assignee separately; roles are enums rather than a separate role catalogue. There is no direct many-to-many join table for tasks.

InventoryItem.currentQuantity is a maintained balance redundant with the movement ledger by design: it enables efficient availability checks. StockMovement.balanceAfter preserves the historical result. Atomic updates protect that redundancy. ProductionRecord.unit is stored alongside productType although the product fixes the unit; a CHECK constraint enforces agreement. These are deliberate trade-offs, so do not claim an unconditional proof that the entire schema is in third normal form. Report totals, low-stock flags, overdue flags and harvest totals are computed rather than persisted. Historical display of catalogue names may reflect later corrections to the same referenced row; there are no separate immutable name snapshots.

## 9. Migration history

| Migration directory | Purpose |
|---|---|
| 20261206000000_init_fields_inventory_tasks | Initial nine tables: users, crops/plantings/harvest, inventory, tasks/comments; indexes and checks |
| 20261213000000_animals_health | Animal and HealthRecord tables and constraints |
| 20261213010000_animal_production | ProductionRecord, product/unit and quantity constraints |
| 20261214000000_v1_archival | BE-10 nullable archive timestamps and three indexes |

Use the repository migration commands, not manual production schema changes. The reviewed backend CI defines empty database deployment, repeated seed and integration tests. No new migration, database connection or execution was performed in this documentation task.

## 10. Reporting and security

Reports use database-side count, groupBy, aggregate and parameterized SQL. The employee task report joins User to Task by assignedToId and uses filtered aggregate counts. Production totals group by product and unit; harvest quantities aggregate in KG. Independent dashboard queries do not guarantee one cross-indicator snapshot.

Passwords and connection credentials are not part of the ERD beyond passwordHash field definition. Database access stays on the server, with role/ownership enforcement at API boundaries. Production backup, TLS and database privileges require deployment verification.

## 11. Scope and remaining checks

Excluded: Farm tenancy, warehouses, automatic harvest/production stock additions, sales/accounting, images, field subdivisions and recent activity log.

- Static source review: all 12 models, 11 FK relations, enums, four migration files and constraint/index definitions inspected.
- FE-08 reports successful PostgreSQL migrations, seed idempotency, 124 integration tests and real API checks. No fresh performance benchmark or introspection was run here.
- Combined archive/low-stock filtering and concurrent reassignment versus worker mutation were reproduced, fixed and regression-tested. No Prisma schema or migration change was required.
- Update the ERD when schema/migrations change; update rule descriptions when accepted application behavior changes.

Sources: [schema.prisma](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/prisma/schema.prisma), [SQL migrations](https://github.com/AMER240/farm-management-system/tree/c378744bb3bcdbbb8d0fdd075223365a4447f95c/backend/prisma/migrations), [API archiving](../api/archiving.md), [API reports](../api/reports.md), [backend CI](../../.github/workflows/backend-ci.yml).


Evidence: [FE-08 QA report](https://github.com/AMER240/farm-management-system/blob/c378744bb3bcdbbb8d0fdd075223365a4447f95c/docs/delivery/fe-08-qa-report.md); [merged develop CI](https://github.com/AMER240/farm-management-system/actions/runs/49860211487).
