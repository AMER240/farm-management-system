# BE-05 – Fields, crops, planting and harvest

Roles: **ADMIN/MANAGER** write, **WORKER** read. No DELETE endpoints: fields and crop types are
[archived](archiving.md) instead, so history is preserved.

| Method | Path | Notes |
|---|---|---|
| GET | `/fields?search=&archived=&page=&limit=` | includes `activePlanting`; archived hidden by default |
| POST | `/fields` | `name` unique, `area` hectares > 0 |
| GET / PATCH | `/fields/:id` | archived fields readable |
| POST | `/fields/:id/archive` · `/fields/:id/restore` | `409` while an active planting exists |
| GET | `/crop-types?search=&archived=` | archived hidden by default |
| GET | `/crop-types/:id` | archived crop types readable |
| POST | `/crop-types` | `name` unique, `expectedGrowthDays` integer ≥ 1 |
| PATCH | `/crop-types/:id` | does not rewrite existing plantings |
| POST | `/crop-types/:id/archive` · `/crop-types/:id/restore` | |
| GET | `/plantings?fieldId=&cropTypeId=&status=&from=&to=` | `from`/`to` filter `plantingDate` |
| POST | `/plantings` | |
| GET / PATCH | `/plantings/:id` | |
| GET | `/plantings/:id/harvests` | newest first |
| POST | `/plantings/:id/harvests` | |

## Rules

- A field has **at most one active planting** (`PLANTED` or `GROWING`). Enforced by a partial unique
  index, so concurrent requests also get `409`.
- `expectedHarvestDate` ≥ `plantingDate`; if omitted it is `plantingDate + expectedGrowthDays`.
- A new planting cannot start before the previous cycle on the field (its planting date or last
  harvest) → `409`.
- Status changes via PATCH: `PLANTED → GROWING`, `PLANTED/GROWING → CANCELLED`. `HARVESTED` is set
  automatically by the first harvest. `HARVESTED` and `CANCELLED` are final; only `notes` can change.
- Harvest: `quantity` KG > 0 (max 3 decimals); `harvestDate` between `plantingDate` and today (UTC);
  not on `CANCELLED` plantings. The first harvest closes the cycle; extra entries are allowed only
  until the next planting is created on the field.
- Archived field or crop type → `POST /plantings` returns `409`; harvests on an archived field → `409`.

## Examples

`POST /api/v1/plantings`

```json
{ "fieldId": "b3f8c2f4-0a9e-4a53-9a55-2f0b5f2c6c11", "cropTypeId": "0c8a7f55-3f0e-4a4e-8f9e-1f2b8b6f4b77", "plantingDate": "2026-03-15" }
```

`201`

```json
{
  "id": "6f1c8a2e-1d1b-4b8e-9a43-3c5e2f8d9a10",
  "field": { "id": "b3f8c2f4-0a9e-4a53-9a55-2f0b5f2c6c11", "name": "North Field" },
  "cropType": { "id": "0c8a7f55-3f0e-4a4e-8f9e-1f2b8b6f4b77", "name": "Wheat" },
  "plantingDate": "2026-03-15",
  "expectedHarvestDate": "2026-07-13",
  "status": "PLANTED",
  "notes": null,
  "harvestCount": 0,
  "totalHarvestKg": "0",
  "createdAt": "2026-03-15T08:00:00.000Z",
  "updatedAt": "2026-03-15T08:00:00.000Z"
}
```

`POST /api/v1/plantings/:id/harvests` → `201`

```json
{ "id": "9a2d4c1e-5b3f-4e8a-a1c2-7d6e5f4a3b21", "plantingId": "6f1c8a2e-1d1b-4b8e-9a43-3c5e2f8d9a10", "quantity": "1250.5", "unit": "KG", "harvestDate": "2026-07-15", "notes": null, "createdAt": "2026-07-15T16:30:00.000Z" }
```

`GET /api/v1/fields` → `200`

```json
{
  "items": [
    {
      "id": "b3f8c2f4-0a9e-4a53-9a55-2f0b5f2c6c11",
      "name": "North Field",
      "area": "12.5",
      "location": "Behind the barn",
      "activePlanting": { "id": "6f1c8a2e-1d1b-4b8e-9a43-3c5e2f8d9a10", "cropTypeName": "Wheat", "status": "GROWING", "plantingDate": "2026-03-15", "expectedHarvestDate": "2026-07-13" },
      "createdAt": "2026-03-01T09:00:00.000Z",
      "updatedAt": "2026-03-01T09:00:00.000Z"
    }
  ],
  "total": 1, "page": 1, "limit": 20
}
```
