# Frontend handoff

Everything the frontend needs to call the backend. The source of truth is Swagger.

| What | Where |
|---|---|
| Swagger UI | `http://localhost:3000/docs` |
| OpenAPI JSON (for typed clients / codegen) | `http://localhost:3000/docs-json` |
| Base URL | `http://localhost:3000/api/v1` (health check: `GET /health`) |
| Shared rules (pagination, decimals, dates, errors) | [API contract](README.md) |

Set `CORS_ORIGIN` in `backend/.env` to the frontend origin (default `http://localhost:3001`).

## Demo accounts

`npm run prisma:seed` creates these users. The password is whatever you put in
`SEED_DEMO_PASSWORD` in `backend/.env`; it is never committed.

| Email | Role | Can do |
|---|---|---|
| `admin@farm.local` | ADMIN | Everything, including user management (`/users`) |
| `manager@farm.local` | MANAGER | All farm writes and reports; no user management |
| `worker@farm.local` | WORKER | Read farm data; work on **their own** tasks (status, comments) |

The seed also adds demo data for every screen: 3 animals with health records and a week of milk and
egg production, 2 fields (one growing wheat, one harvested corn), 3 inventory items with stock
movements (wheat seed is below its minimum, so `/inventory/alerts` is not empty), and 3 tasks for the
demo worker (TODO, IN_PROGRESS with a comment, DONE).

## Role matrix

| Area | GET | POST / PATCH / Archive / Restore |
|---|---|---|
| `/users` | ADMIN | ADMIN (`POST /users`, `PATCH /users/:id`) |
| `/users/assignable` | ADMIN, MANAGER | – |
| `/animals`, health and production records | all roles | ADMIN, MANAGER (health records: `archive`/`restore`; production: `DELETE`) |
| `/fields`, `/crop-types`, `/plantings`, harvests | all roles | ADMIN, MANAGER (fields & crop types: `archive`/`restore`; `409` if field has active planting or archived resource is used) |
| `/inventory/*` | all roles | ADMIN, MANAGER (items: `archive`/`restore`; `409` on movement for archived item or insufficient stock) |
| `/tasks` | all roles (WORKER sees only own) | create/edit: ADMIN, MANAGER; `PATCH /tasks/:id/status` (WORKER forward-only, ADMIN/MANAGER incl. reopen) and comments: assignee or ADMIN/MANAGER |
| `/reports/*` | ADMIN, MANAGER | – |

Frontend UI permission checks are **fail-closed**: unauthenticated, loading, or `401`/error states hide all write, archive, status-change, and comment controls, while the backend enforces the real permissions on every request.

Fields, crop types, inventory items and health records are **archived, not deleted** (`POST …/archive`,
`POST …/restore`); lists hide archived rows unless `?archived=true|all`. Details: [archiving](archiving.md).
Employee task report: `GET /reports/tasks` ([reports](reports.md#get-apiv1reportstasks)).

## Error handling

All errors use `{ "statusCode", "message", "error" }`. `message` is a string, or an array of
strings for validation errors (400). Handle these statuses:

| Status | Frontend action |
|---|---|
| 400 | Show the validation messages next to the form |
| 401 | Token missing/expired or account deactivated: clear the token and go to login |
| 403 | Hide or disable the action for this role |
| 404 | Show "not found" |
| 409 | Show `message` (duplicate tag, insufficient stock, archived animal/field/item, active planting…) |
| 429 | Login only: too many attempts. Wait `Retry-After` seconds |

## Sample responses (from the seeded database)

`POST /api/v1/auth/login` → 200

```json
{
  "accessToken": "<JWT>",
  "user": {
    "id": "3fb2b82c-03ac-472f-9825-9eebdb813d94",
    "name": "Demo Worker",
    "role": "WORKER",
    "email": "worker@farm.local",
    "active": true,
    "createdAt": "2026-12-13T06:56:53.446Z",
    "updatedAt": "2026-12-13T06:56:53.446Z"
  }
}
```

`GET /api/v1/animals?limit=1` → 200

```json
{
  "items": [
    {
      "id": "9b9b8d98-0d6d-4839-9a91-36cb5feec823",
      "tagNumber": "TR-0001",
      "name": "Sarıkız",
      "type": "COW",
      "birthDate": "2022-03-14",
      "gender": "FEMALE",
      "status": "ACTIVE",
      "isArchived": false,
      "createdAt": "2026-12-13T06:56:53.461Z",
      "updatedAt": "2026-12-13T06:56:53.461Z"
    }
  ],
  "total": 3,
  "page": 1,
  "limit": 1
}
```

`GET /api/v1/animals/:id/production-records/summary` → 200

```json
{
  "animalId": "9b9b8d98-0d6d-4839-9a91-36cb5feec823",
  "totals": [{ "productType": "MILK", "unit": "LITER", "quantity": "129", "records": 7 }]
}
```

`GET /api/v1/plantings?limit=1` → 200

```json
{
  "items": [
    {
      "id": "81e839b7-b562-4dd5-8966-ac96f5d50236",
      "field": { "id": "d19d39f9-8832-42a6-9c1f-45fbfc79578d", "name": "North Field" },
      "cropType": { "id": "ed702f64-2247-4177-850c-7629c261e805", "name": "Wheat" },
      "plantingDate": "2026-10-14",
      "expectedHarvestDate": "2027-02-11",
      "status": "GROWING",
      "notes": null,
      "harvestCount": 0,
      "totalHarvestKg": "0",
      "createdAt": "2026-12-13T06:59:32.610Z",
      "updatedAt": "2026-12-13T06:59:32.610Z"
    }
  ],
  "total": 2,
  "page": 1,
  "limit": 1
}
```

`GET /api/v1/inventory/alerts` → 200

```json
{
  "items": [
    {
      "id": "a51a8efc-3361-4d86-9310-1f001a09a986",
      "name": "Wheat seed",
      "category": "SEED",
      "unit": "KG",
      "minQuantity": "100",
      "currentQuantity": "80",
      "isLowStock": true,
      "createdAt": "2026-12-13T06:56:53.458Z",
      "updatedAt": "2026-12-13T06:59:32.621Z"
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20
}
```

`GET /api/v1/tasks?limit=1` (as the worker) → 200

```json
{
  "items": [
    {
      "id": "60452d51-2a1e-4552-8f99-2f4ef4551292",
      "title": "Clean the chicken coop",
      "description": null,
      "status": "DONE",
      "priority": "LOW",
      "dueDate": "2026-12-11",
      "isOverdue": false,
      "completedAt": "2026-12-11T00:00:00.000Z",
      "assignedTo": { "id": "3fb2b82c-03ac-472f-9825-9eebdb813d94", "fullName": "Demo Worker" },
      "createdBy": { "id": "063464b0-c35e-4524-8e4d-e5a0c072a44a", "fullName": "Demo Admin" },
      "commentCount": 0,
      "createdAt": "2026-12-13T06:59:32.629Z",
      "updatedAt": "2026-12-13T06:59:32.629Z"
    }
  ],
  "total": 3,
  "page": 1,
  "limit": 1
}
```

`GET /api/v1/reports/summary` (dashboard, as the manager) → 200

```json
{
  "range": { "from": "2026-11-14", "to": "2026-12-13", "days": 30 },
  "animals": {
    "total": 3,
    "byType": [
      { "type": "COW", "count": 1 },
      { "type": "CHICKEN", "count": 1 },
      { "type": "SHEEP", "count": 1 }
    ],
    "byStatus": [{ "status": "ACTIVE", "count": 3 }]
  },
  "fields": { "total": 2, "active": 1 },
  "plantings": {
    "active": 1,
    "byStatus": [
      { "status": "PLANTED", "count": 0 },
      { "status": "GROWING", "count": 1 },
      { "status": "HARVESTED", "count": 1 },
      { "status": "CANCELLED", "count": 0 }
    ]
  },
  "production": {
    "totals": [
      { "product": "EGGS", "unit": "PIECE", "quantity": "10" },
      { "product": "MILK", "unit": "LITER", "quantity": "129" }
    ]
  },
  "harvest": { "totalKg": "5400.5", "count": 1 },
  "inventory": {
    "lowStockCount": 1,
    "lowStockItems": [
      {
        "id": "a51a8efc-3361-4d86-9310-1f001a09a986",
        "name": "Wheat seed",
        "unit": "KG",
        "currentQuantity": "80",
        "minQuantity": "100"
      }
    ]
  },
  "tasks": { "total": 3, "byStatus": { "TODO": 1, "IN_PROGRESS": 1, "DONE": 1 }, "overdue": 0 }
}
```

Ids and timestamps differ on every machine. Per-module request/response details: [auth and users](auth-users.md) ·
[animals](animals.md) · [production](production.md) · [crops](crops.md) · [inventory](inventory.md) ·
[tasks](tasks.md) · [reports](reports.md).
