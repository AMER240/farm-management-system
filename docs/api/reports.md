# BE-08 – Dashboard and reports

Roles: **ADMIN/MANAGER only** (WORKER → 403).

Query for every report: `?from=YYYY-MM-DD&to=YYYY-MM-DD` (inclusive, UTC).
Default: `to` = today, `from` = `to − 29 days` (last 30 days). `from > to` or more than **366 days** → `400`.

- **Current-state** values ignore the range: animals, fields, plantings, low stock, tasks.
- **Date-filtered** values: production totals, harvest KG.
- Empty database → zeros and empty arrays (never `null`).
- Units are never mixed: production is grouped by `product` **and** `unit`.

## `GET /api/v1/reports/summary`

```json
{
  "range": { "from": "2026-11-07", "to": "2026-12-06", "days": 30 },
  "animals": {
    "total": 24,
    "byType": [{ "type": "COW", "count": 4 }, { "type": "CHICKEN", "count": 20 }],
    "byStatus": [{ "status": "ACTIVE", "count": 24 }]
  },
  "fields": { "total": 3, "active": 2 },
  "plantings": {
    "active": 2,
    "byStatus": [
      { "status": "PLANTED", "count": 1 },
      { "status": "GROWING", "count": 1 },
      { "status": "HARVESTED", "count": 4 },
      { "status": "CANCELLED", "count": 0 }
    ]
  },
  "production": { "totals": [{ "product": "EGG", "unit": "PIECE", "quantity": "30" }, { "product": "MILK", "unit": "LITER", "quantity": "120.5" }] },
  "harvest": { "totalKg": "1500.25", "count": 2 },
  "inventory": {
    "lowStockCount": 1,
    "lowStockItems": [{ "id": "2b9f3c1d-7e6a-4f5b-8c9d-0e1f2a3b4c5d", "name": "Dairy feed mix", "unit": "KG", "currentQuantity": "5", "minQuantity": "10" }]
  },
  "tasks": { "total": 5, "byStatus": { "TODO": 2, "IN_PROGRESS": 0, "DONE": 3 }, "overdue": 1 }
}
```

`lowStockItems` holds at most 50 items (by name); `lowStockCount` is the full count.

## `GET /api/v1/reports/harvest`

One point per day of the range (zero-filled):

```json
{
  "range": { "from": "2026-12-01", "to": "2026-12-04", "days": 4 },
  "unit": "KG",
  "total": "14.5",
  "points": [
    { "date": "2026-12-01", "quantity": "0" },
    { "date": "2026-12-02", "quantity": "10.5" },
    { "date": "2026-12-03", "quantity": "0" },
    { "date": "2026-12-04", "quantity": "4" }
  ]
}
```

## `GET /api/v1/reports/production`

```json
{
  "range": { "from": "2026-12-01", "to": "2026-12-02", "days": 2 },
  "series": [
    { "product": "MILK", "unit": "LITER", "total": "15", "points": [{ "date": "2026-12-01", "quantity": "10" }, { "date": "2026-12-02", "quantity": "5" }] }
  ]
}
```

## Integration with BE-03 / BE-04

Animals and production data come through two ports so reports do not depend on their schema:

- `src/reports/ports/animal-report.source.ts` → `AnimalReportSource { countByType(); countByStatus() }`
- `src/reports/ports/production-report.source.ts` → `ProductionReportSource { totals(from, to); daily(from, to) }`
  (`from`/`to` are inclusive UTC dates; aggregate with Prisma `groupBy`, group by product **and** unit).

BE-03 provides `PrismaAnimalReportSource` (`src/animals/animal-report.source.ts`); production
still uses `EmptyProductionReportSource` until BE-04. Animal totals include archived animals
(see `byStatus`). Until a module exists, its `Empty*` implementation returns no data. To connect, implement the
interface in the animals/production module, export it, and replace the provider in
`src/reports/reports.module.ts`:

```ts
{ provide: ANIMAL_REPORT_SOURCE, useExisting: PrismaAnimalReportSource },
{ provide: PRODUCTION_REPORT_SOURCE, useExisting: PrismaProductionReportSource },
```
