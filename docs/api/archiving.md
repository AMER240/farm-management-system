# BE-10 – Archiving (soft delete)

V1 never physically deletes fields, crop types, inventory items or health records through the API
(FR-04, FR-06, FR-08, Section 7.3). They are **archived** instead: the row and every relation
(plantings, harvests, stock movements, the parent animal) are kept, so history stays complete.

| Resource | Archive | Restore |
|---|---|---|
| Field | `POST /fields/:id/archive` | `POST /fields/:id/restore` |
| Crop type | `POST /crop-types/:id/archive` | `POST /crop-types/:id/restore` |
| Inventory item | `POST /inventory/items/:id/archive` | `POST /inventory/items/:id/restore` |
| Health record | `POST /animals/:id/health-records/:recordId/archive` | `POST /animals/:id/health-records/:recordId/restore` |

- Roles: **ADMIN/MANAGER** (WORKER → `403`). Unknown id → `404`. Both return `200` with the updated
  resource.
- **Idempotent**: archiving an archived row returns it unchanged (the first `archivedAt` is kept);
  restoring an active row is a no-op.
- Every archivable response has `isArchived` (boolean) and `archivedAt` (ISO timestamp or `null`).
- **Lists hide archived rows by default.** `?archived=false` (default) active only, `?archived=true`
  archived only, `?archived=all` both. Any other value → `400`. Applies to `GET /fields`,
  `GET /crop-types`, `GET /inventory/items` and `GET /animals/:id/health-records`; it combines with the
  other filters.
- **History stays readable**: `GET /fields/:id`, `GET /crop-types/:id` and `GET /inventory/items/:id`
  return archived rows; plantings, harvests and stock movements keep their `field`, `cropType` and
  `item` references and can still be filtered by those ids.
- Names stay unique across active and archived rows (a new field cannot reuse an archived field's
  name → `409`; restore it instead).
- PATCH still works on archived rows (corrections), with the usual rules.

## No new operational use (`409`)

| Archived | Blocked |
|---|---|
| Field | `POST /plantings` on it, `POST /plantings/:id/harvests` for its plantings |
| Crop type | `POST /plantings` with it. Plantings already running are not affected. |
| Inventory item | `POST /inventory/movements` for it |

- A field with an active (`PLANTED`/`GROWING`) planting cannot be archived → `409`; harvest or cancel
  the planting first.
- Archived items never count as low stock: `isLowStock` is `false`, and they are left out of
  `GET /inventory/alerts` and the dashboard's low-stock list.
- The dashboard's `fields.total` counts active fields only.
- Archive/restore and the blocked writes lock the same row (`SELECT … FOR UPDATE`, crop types
  `FOR SHARE` on planting), so a concurrent planting or movement cannot slip past an archive.

## Health records

`DELETE /animals/:id/health-records/:recordId` is kept for existing clients but now **archives** the
record (`204`, deprecated in Swagger); nothing is removed from the database. Archived records can
still be corrected with PATCH and restored, also for SOLD/DECEASED animals. An archived record still
counts for the `birthDate` rule (a birth date cannot move after the animal's first health record).

```json
{
  "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  "animalId": "5f0c6a2e-1b7d-4c3e-9a8f-2d4b6c8e0a1f",
  "diagnosis": "Mastitis",
  "treatment": null,
  "recordDate": "2026-12-10",
  "notes": null,
  "isArchived": true,
  "archivedAt": "2026-12-14T08:00:00.000Z",
  "createdAt": "2026-12-10T09:00:00.000Z",
  "updatedAt": "2026-12-14T08:00:00.000Z"
}
```

Production records (BE-04) are unchanged and still support DELETE.
