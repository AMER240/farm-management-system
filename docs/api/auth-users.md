# BE-02 Auth and users

All routes here use the `/api/v1` prefix.

| Method and route | Access | Response |
|---|---|---|
| `POST /auth/login` | Public | `200` with `{ accessToken, user }` |
| `GET /auth/me` | Any active user | `200` with the caller's user profile |
| `GET /users` | ADMIN | `200` with a paginated list of user profiles |
| `POST /users` | ADMIN | `201` with the new user profile |
| `GET /users/:id` | ADMIN | `200` with the user profile |
| `PATCH /users/:id` | ADMIN | `200` with the updated user profile |
| `GET /users/assignable` | ADMIN, MANAGER | `200` with a paginated list of active users |

## Login and profiles

Send `{ "email": "worker@farm.local", "password": "demo-password" }` to `POST /auth/login`.
Use the returned token as `Authorization: Bearer <accessToken>`. The signed payload identifies
the user with `sub` and carries the role at issue time. The API checks the current database
role and active status on each protected request.

A user profile contains `id`, `name`, `email`, `role`, `active`, `createdAt`, and `updatedAt`.
Login is limited to `LOGIN_RATE_LIMIT` attempts (default 10) per client IP per minute; further
attempts receive `429 Too Many Requests` with a `Retry-After` header in seconds.

Invalid credentials, expired tokens, and inactive accounts receive `401`. An active user
without the required role receives `403`.

## User management

Send `{ "name": "Demo Worker", "email": "worker@farm.local", "password": "demo-password", "role": "WORKER" }`
to create a user. `active` defaults to `true`. PATCH accepts any subset of the create fields.
Set `{ "active": false }` to deactivate a user. A deactivated user's existing token receives
`401` on the next protected request. A role change takes effect on the next protected request.

New passwords must be 8 to 128 characters. Names are at most 100 characters and emails at most
254. Login only checks the 128 character upper bound, and it spends the same hashing work for
unknown emails so response times do not reveal which accounts exist. There is no DELETE route
and no public registration: ADMIN creates accounts and deactivates them with `active: false`.

Emails are trimmed and lowercased on login and writes. Duplicate emails and deactivation or
demotion of the last active ADMIN return `409`. Invalid DTOs return `400`, and unknown UUIDs
return `404`.

## Lists and task assignment

Both lists return `{ items, total, page, limit }`. Page defaults to 1 and limit defaults to 20,
with a maximum limit of 100. `GET /users?search=demo` searches by name or email.
`GET /users/assignable?search=demo` searches active users by name for the task assignee dropdown.
Each assignable item contains exactly `id`, `name`, and `role`.
