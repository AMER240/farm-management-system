# BE-03 – Animals and health records

| Method         | Path                                                 | ADMIN/MANAGER      | WORKER |
| -------------- | ---------------------------------------------------- | ------------------ | ------ |
| GET            | `/animals?type=&status=&tag=&page=&limit=`           | ✓                  | ✓      |
| POST           | `/animals`                                           | ✓                  | 403    |
| GET            | `/animals/:id`                                       | ✓                  | ✓      |
| PATCH          | `/animals/:id` (details and/or `status`)             | ✓                  | 403    |
| GET            | `/animals/:id/health-records?from=&to=&archived=&page=&limit=` | ✓        | ✓      |
| POST           | `/animals/:id/health-records`                        | ✓                  | 403    |
| PATCH          | `/animals/:id/health-records/:recordId`              | ✓                  | 403    |
| POST           | `/animals/:id/health-records/:recordId/archive` · `/restore` | ✓          | 403    |
| DELETE         | `/animals/:id/health-records/:recordId` (archives, `204`, deprecated) | ✓ | 403    |

## Rules

- `type`: `COW`, `CHICKEN`, `SHEEP`, `GOAT`. `gender`: `FEMALE`, `MALE`.
  `status`: `ACTIVE`, `SICK`, `SOLD`, `DECEASED`. New animals start `ACTIVE`.
- `tagNumber` is required, at most 50 characters, trimmed and stored **upper-case**; it is unique
  regardless of case (`tr-0001` and `TR-0001` clash) → `409`.
- `birthDate` (`YYYY-MM-DD`) cannot be in the future → `400`, and on PATCH cannot move after the
  animal's first health record → `400`.
- `type` cannot change once the animal has production records → `409` (milk/egg history must match
  the species; see [production](production.md)). Without production records it can still be corrected.
- Filters: `type`, `status`, `tag` (case-insensitive partial match). Sorted by `tagNumber`.
- **Status flow** (PATCH `{ "status": … }`): `ACTIVE ↔ SICK`; `ACTIVE`/`SICK → SOLD` or
  `DECEASED`. `SOLD` and `DECEASED` **archive** the animal and are final. Anything else → `409`.
  Sending the current status is a no-op. Details and status may change in one request.
- Animals are never deleted. An archived animal (`isArchived: true`) cannot be edited and gets no
  new health records → `409`. Its existing records stay readable and can still be corrected or
  archived.
- Health record `recordDate` must be between the animal's `birthDate` and today → `400`.
  `diagnosis` 1–200 chars; `treatment` ≤ 1000 and `notes` ≤ 2000, optional (`null` clears them).
- Records are nested: an unknown animal, or a record that belongs to another animal → `404`.
  Lists are newest first (`recordDate`, then creation time).
- Health records are **never physically deleted** (FR-04): archive hides them from the default
  list (`?archived=true|all` shows them), keeps the link to the animal and stays reversible. See
  [archiving](archiving.md).

## Examples

`POST /api/v1/animals`

```json
{
  "tagNumber": "tr-0001",
  "name": "Sarıkız",
  "type": "COW",
  "birthDate": "2023-04-15",
  "gender": "FEMALE"
}
```

`201`

```json
{
  "id": "5f0c6a2e-1b7d-4c3e-9a8f-2d4b6c8e0a1f",
  "tagNumber": "TR-0001",
  "name": "Sarıkız",
  "type": "COW",
  "birthDate": "2023-04-15",
  "gender": "FEMALE",
  "status": "ACTIVE",
  "isArchived": false,
  "createdAt": "2026-12-13T08:00:00.000Z",
  "updatedAt": "2026-12-13T08:00:00.000Z"
}
```

`PATCH /api/v1/animals/:id` `{ "status": "SOLD" }` → `200` with `"status": "SOLD", "isArchived": true`.
A later `{ "status": "ACTIVE" }` → `409`:

```json
{
  "statusCode": 409,
  "message": "Animal is archived as SOLD; its status can no longer change",
  "error": "Conflict"
}
```

`POST /api/v1/animals/:id/health-records`

```json
{
  "diagnosis": "Mastitis",
  "treatment": "Antibiotic course, 5 days",
  "recordDate": "2026-12-10"
}
```

`201`

```json
{
  "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  "animalId": "5f0c6a2e-1b7d-4c3e-9a8f-2d4b6c8e0a1f",
  "diagnosis": "Mastitis",
  "treatment": "Antibiotic course, 5 days",
  "recordDate": "2026-12-10",
  "notes": null,
  "createdAt": "2026-12-13T08:05:00.000Z",
  "updatedAt": "2026-12-13T08:05:00.000Z"
}
```

## For other modules (BE-04)

Import `AnimalsModule`. `AnimalsService.getDomainAnimal(id)` returns the `Animal` domain object
(404 if missing): use `assertCanReceiveRecords()` (409 for SOLD/DECEASED) and
`assertValidRecordDate(date, today)` for nested records. `ANIMALS_REPOSITORY` is exported too.
