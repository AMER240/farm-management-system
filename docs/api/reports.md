# BE-08 – Dashboard and reports

Roles: **ADMIN/MANAGER only** (WORKER → 403).

Query for every report: `?from=YYYY-MM-DD&to=YYYY-MM-DD` (inclusive, UTC).
Default: `to` = today, `from` = `to − 29 days` (last 30 days). `from > to` or more than **366 days** → `400`.

- **Current-state** values ignore the range: animals, fields, plantings, low stock, tasks, and the
  whole [employee task report](#get-apiv1reportstasks). Archived fields and items are not counted.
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
  "production": { "totals": [{ "product": "EGGS", "unit": "PIECE", "quantity": "30" }, { "product": "MILK", "unit": "LITER", "quantity": "120.5" }] },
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

## `GET /api/v1/reports/tasks`

Task completion and overdue tasks by employee (FR-10). ADMIN/MANAGER only (WORKER → `403`).
`from`/`to` are not used: it is a current-state report.

Counting rules:

- `totalAssigned`: every task assigned to the employee. `completed`: status `DONE`.
  `open`: `TODO` or `IN_PROGRESS` (`completed + open = totalAssigned`).
- `overdue`: open tasks whose `dueDate` is **before** `asOf` (today, UTC). A task due today is not
  overdue; tasks without `dueDate` and `DONE` tasks are never overdue. This is the same rule as
  `tasks.overdue` in the summary, so `totals.overdue` matches it.
- Employees: every **active** user (all roles, zero counts when they have no tasks) plus inactive
  users who still have assigned tasks, ordered by name. One aggregate SQL query (no N+1).
- No users → `employees: []` and zero totals.

```json
{
  "asOf": "2026-12-14",
  "employees": [
    { "id": "7d9f…", "name": "Ali Worker", "email": "worker@farm.local", "role": "WORKER", "active": true,
      "totalAssigned": 6, "completed": 2, "open": 4, "overdue": 2 },
    { "id": "1c2b…", "name": "Mia Manager", "email": "manager@farm.local", "role": "MANAGER", "active": true,
      "totalAssigned": 0, "completed": 0, "open": 0, "overdue": 0 }
  ],
  "totals": { "totalAssigned": 6, "completed": 2, "open": 4, "overdue": 2 }
}
```

## Downloads

| Route | Query |
|---|---|
| `GET /api/v1/reports/production/export` | `format`, `from`, `to` |
| `GET /api/v1/reports/harvest/export` | `format`, `from`, `to` |
| `GET /api/v1/reports/tasks/export` | `format` (`from`/`to` → `400`) |

`format` is required: `csv` or `html`; anything else → `400`. Roles, range rules and numbers are those of
the matching JSON report. The file is sent as an attachment, e.g. `harvest_2026-12-01_2026-12-04.csv`.

- CSV: UTF-8 with BOM, comma separated, `.` as decimal separator. A cell that starts with
  `=`, `+`, `-`, `@`, tab or carriage return gets a leading `'` so spreadsheets do not run it as a formula.
- HTML: a standalone page for printing.
- The bearer token is required, so a plain link does not work; fetch the file with the API client.

## Integration with BE-03 / BE-04

Animals and production data come through two ports so reports do not depend on their schema:

- `src/reports/ports/animal-report.source.ts` → `AnimalReportSource { countByType(); countByStatus() }`
- `src/reports/ports/production-report.source.ts` → `ProductionReportSource { totals(from, to); daily(from, to) }`
  (`from`/`to` are inclusive UTC dates; aggregate with Prisma `groupBy`, group by product **and** unit).

BE-03 provides `PrismaAnimalReportSource` (`src/animals/animal-report.source.ts`); animal totals
include archived animals (see `byStatus`). BE-04 provides `PrismaProductionReportSource`: `ReportsModule`
imports `ProductionModule`, which exports `PRODUCTION_REPORT_SOURCE`
(see [production](production.md#aggregation-contract-for-be-08-reports); `product` is `MILK` or `EGGS`).
