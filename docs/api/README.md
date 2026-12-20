# API contract

Shared rules for every endpoint:

- Prefix `/api/v1`, JSON in camelCase, UUID ids.
- Dates are `YYYY-MM-DD` (UTC calendar days); timestamps are ISO 8601.
- **Decimal quantities are strings** (`"1250.5"`). Requests accept strings (numbers are tolerated and
  converted). Trailing zeros are not preserved in responses (`"12.50"` → `"12.5"`).
- Lists: `?page=1&limit=20` (max 100) → `{ "items": [], "total": 0, "page": 1, "limit": 20 }`.
- Auth: `Authorization: Bearer <JWT>`. Errors use the standard Nest shape:
  `{ "statusCode": 409, "message": "…", "error": "Conflict" }`.

| Status | Meaning |
|---|---|
| 400 | Validation failed / business date rule (e.g. harvest in the future) |
| 401 | Missing or invalid token |
| 403 | Role not allowed (e.g. WORKER writing animals), or a WORKER touching a task that is not theirs |
| 404 | Resource (or referenced field / crop type / item / assignee / parent animal) not found |
| 409 | Business conflict (duplicate name, active planting exists, insufficient stock, invalid transition, production for a sold/deceased animal, archived field/crop type/item) |
| 429 | `POST /auth/login` only: more than `LOGIN_RATE_LIMIT` attempts per minute from one IP (see `Retry-After`) |

Responses never contain password hashes. Every response carries security headers (Helmet: CSP,
`X-Content-Type-Options: nosniff`, `X-Frame-Options`, HSTS, …) and no `X-Powered-By`.

Frontend start page with demo accounts, role matrix and sample responses: [frontend handoff](frontend-handoff.md).

Module docs: [auth and users](auth-users.md) · [animals and health](animals.md) · [production](production.md) · [crops](crops.md) · [inventory](inventory.md) · [tasks](tasks.md) · [reports](reports.md) · [archiving](archiving.md)
