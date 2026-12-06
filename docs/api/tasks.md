# BE-07 – Tasks and comments

| Method | Path | ADMIN/MANAGER | WORKER |
|---|---|---|---|
| GET | `/tasks?status=&assignedToId=&priority=&dueFrom=&dueTo=&overdue=` | all tasks | own tasks only (`assignedToId` ignored) |
| POST | `/tasks` | ✓ | 403 |
| GET | `/tasks/:id` | ✓ | own only, else 403 |
| PATCH | `/tasks/:id` | ✓ (title, description, assignee, priority, dueDate) | 403 |
| PATCH | `/tasks/:id/status` | ✓ incl. reopen | own only, forward only |
| GET / POST | `/tasks/:id/comments` | ✓ | own only |

## Rules

- Assignee must exist (`404`) and be **active** (`400`). Use `GET /api/v1/users/assignable` (BE-02)
  for the dropdown.
- `dueDate` is optional, `YYYY-MM-DD`, not in the past on create; `null` clears it on PATCH.
- Status flow: `TODO → IN_PROGRESS → DONE`. ADMIN/MANAGER may reopen: `DONE → TODO`,
  `DONE → IN_PROGRESS`, `IN_PROGRESS → TODO`. Anything else → `409`.
- `completedAt` is set on `DONE` and cleared on reopen.
- `isOverdue` is computed: `dueDate < today (UTC)` and status ≠ `DONE`. Sorted by `dueDate` (nulls last).
- Comments: 1–2000 characters (trimmed), oldest first.

## Examples

`POST /api/v1/tasks`

```json
{ "title": "Repair the irrigation pump", "assignedToId": "3e2d1c0b-9a8f-4e7d-6c5b-4a3f2e1d0c9b", "priority": "HIGH", "dueDate": "2026-12-20" }
```

`201`

```json
{
  "id": "8b7a6f5e-4d3c-4b2a-9f0e-1d2c3b4a5f6e",
  "title": "Repair the irrigation pump",
  "description": null,
  "status": "TODO",
  "priority": "HIGH",
  "dueDate": "2026-12-20",
  "isOverdue": false,
  "completedAt": null,
  "assignedTo": { "id": "3e2d1c0b-9a8f-4e7d-6c5b-4a3f2e1d0c9b", "fullName": "Field Worker" },
  "createdBy": { "id": "7c1e2d3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f", "fullName": "Farm Manager" },
  "commentCount": 0,
  "createdAt": "2026-12-06T08:00:00.000Z",
  "updatedAt": "2026-12-06T08:00:00.000Z"
}
```

`PATCH /api/v1/tasks/:id/status` `{ "status": "IN_PROGRESS" }` → `200` (same shape as above).

`POST /api/v1/tasks/:id/comments` `{ "content": "Replaced the seal." }` → `201`

```json
{ "id": "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", "taskId": "8b7a6f5e-4d3c-4b2a-9f0e-1d2c3b4a5f6e", "user": { "id": "3e2d1c0b-9a8f-4e7d-6c5b-4a3f2e1d0c9b", "fullName": "Field Worker" }, "content": "Replaced the seal.", "createdAt": "2026-12-06T15:20:00.000Z" }
```
