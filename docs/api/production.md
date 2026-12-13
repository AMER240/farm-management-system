# BE-04 – Animal production

Roles: **ADMIN/MANAGER** write, **WORKER** read.

| Method | Path | Notes |
|---|---|---|
| GET | `/animals/:animalId/production-records?productType=&from=&to=` | newest `recordDate` first; `from`/`to` inclusive UTC days |
| POST | `/animals/:animalId/production-records` | `201` |
| GET | `/animals/:animalId/production-records/summary?from=&to=` | totals per product **and** unit |
| GET / PATCH | `/animals/:animalId/production-records/:recordId` | PATCH takes any subset of the POST body |
| DELETE | `/animals/:animalId/production-records/:recordId` | `204` |

## Rules

| Product | Unit | Produced by | Quantity |
|---|---|---|---|
| `MILK` | `LITER` | `COW`, `SHEEP`, `GOAT` | decimal > 0, up to 3 decimals |
| `EGGS` | `PIECE` | `CHICKEN` | whole number > 0 |

- `unit` is optional in requests: it is fixed by the product. If sent, it must match → otherwise `400`.
- Wrong product for the species (e.g. milk from a chicken) → `400`. Fractional eggs → `400`.
- `recordDate` in the future (UTC) or before the animal's `birthDate` → `400`.
- New records for a `SOLD` or `DECEASED` animal → `409`. Existing records of such an animal can still
  be corrected (PATCH) or deleted, so history can be fixed.
- Unknown animal, or a record that belongs to another animal → `404`.
- `notes`: optional, max 1000 characters; `null` or blank clears it.
- The database also enforces quantity > 0, unit matches product and whole eggs (CHECK constraints).
- Create, PATCH and DELETE run inside the BE-03 animal row lock (`AnimalsService.withLockedAnimal`),
  so they are serialized with archiving and `birthDate` changes: a create queued behind an archive
  gets `409`, and a date that a concurrent `birthDate` change makes invalid gets `400`.
- An animal's `birthDate` cannot move after its earliest health **or production** record → `400`.
- An animal's `type` is fixed once it has production records: `PATCH /animals/:id` with a different
  `type` → `409` (also COW → GOAT/SHEEP). This keeps every MILK/EGGS record valid for its species.
  The check runs inside the same animal row lock, so it cannot race with a new production record.

## Examples

`POST /api/v1/animals/9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d/production-records`

```json
{ "productType": "MILK", "quantity": "12.5", "unit": "LITER", "recordDate": "2026-12-12", "notes": "Morning milking" }
```

`201`

```json
{
  "id": "0f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2910",
  "animalId": "9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d",
  "productType": "MILK",
  "quantity": "12.5",
  "unit": "LITER",
  "recordDate": "2026-12-12",
  "notes": "Morning milking",
  "createdAt": "2026-12-12T08:30:00.000Z",
  "updatedAt": "2026-12-12T08:30:00.000Z"
}
```

`GET /api/v1/animals/9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d/production-records/summary?from=2026-12-01&to=2026-12-31`

```json
{
  "animalId": "9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d",
  "totals": [{ "productType": "MILK", "unit": "LITER", "quantity": "84.5", "records": 7 }]
}
```

## Aggregation contract (for BE-08 reports)

`src/production/production-report.source.ts` implements `ProductionReportSource` and is provided as
`PRODUCTION_REPORT_SOURCE` by `ProductionModule`, which `ReportsModule` imports.

- Sums run in PostgreSQL with Prisma `groupBy` on `productType` **and** `unit` (daily: plus
  `recordDate`), so different units are never added together.
- `product` is the `ProductType` value: `MILK` or `EGGS`. `unit` is `LITER` or `PIECE`.
- `from` and `to` are inclusive UTC days on `recordDate`.

## Design (OOP)

- `ProductionStrategy` interface with `MilkProductionStrategy` and `EggProductionStrategy`
  (Strategy pattern): each knows its unit, producing species, quantity rule and how to aggregate.
- `BaseProductionStrategy` is an abstract template (Template Method) shared by both; eggs override
  the quantity hook to require whole numbers.
- `ProductionStrategyRegistry` resolves the strategy by product, so the service never branches on
  the product type (Open/Closed: a new product is a new strategy class).
- `ProductionPolicy` holds the product-independent rule (no new production for archived
  animals); record dates are checked by the BE-03 domain `Animal.assertValidRecordDate`.
