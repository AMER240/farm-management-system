# BE-06 – Inventory and stock movements

Roles: **ADMIN/MANAGER** write, **WORKER** read (items, movements, alerts).

| Method | Path | Notes |
|---|---|---|
| GET | `/inventory/items?category=&search=&lowStock=true&archived=` | archived hidden by default |
| POST | `/inventory/items` | balance starts at `0` |
| GET / PATCH | `/inventory/items/:id` | `currentQuantity` is never writable |
| POST | `/inventory/items/:id/archive` · `/inventory/items/:id/restore` | soft delete, see [archiving](archiving.md) |
| GET | `/inventory/movements?itemId=&type=IN\|OUT&from=&to=` | newest first; `from`/`to` are UTC days of `createdAt` (inclusive) |
| POST | `/inventory/movements` | |
| GET | `/inventory/alerts` | active items with `currentQuantity <= minQuantity` |

## Rules

- **Opening balance** = first `IN` movement. Movements are **immutable**; fix mistakes with an opposite
  movement.
- Balance update and movement insert happen in **one transaction** (both or neither).
- `OUT` uses a conditional decrement, so stock never goes negative even with concurrent requests →
  `409 Insufficient stock: requested 15, available 10`.
- `unit` cannot change once the item has movements → `409`.
- `PIECE` items accept whole numbers only (`quantity`, `minQuantity`) → `400`.
- Low stock: `currentQuantity <= minQuantity` (`isLowStock` on every item); archived items are never low stock.
- Items are never deleted. An archived item keeps its movement history but accepts no new movements → `409`.
- Harvests/production are **not** added to inventory automatically (MVP).

## Examples

`POST /api/v1/inventory/movements`

```json
{ "itemId": "2b9f3c1d-7e6a-4f5b-8c9d-0e1f2a3b4c5d", "type": "OUT", "quantity": "15", "reason": "Morning feeding" }
```

`201`

```json
{
  "id": "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a",
  "item": { "id": "2b9f3c1d-7e6a-4f5b-8c9d-0e1f2a3b4c5d", "name": "Dairy feed mix", "unit": "KG" },
  "type": "OUT",
  "quantity": "15",
  "balanceAfter": "85",
  "reason": "Morning feeding",
  "createdBy": { "id": "7c1e2d3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f", "fullName": "Farm Manager" },
  "createdAt": "2026-03-02T10:15:00.000Z"
}
```

`GET /api/v1/inventory/items/:id` → `200`

```json
{ "id": "2b9f3c1d-7e6a-4f5b-8c9d-0e1f2a3b4c5d", "name": "Dairy feed mix", "category": "FEED", "unit": "KG", "minQuantity": "500", "currentQuantity": "85", "isLowStock": true, "createdAt": "2026-03-01T09:00:00.000Z", "updatedAt": "2026-03-02T10:15:00.000Z" }
```
