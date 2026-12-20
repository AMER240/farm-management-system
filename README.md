# Farm Management System
## Çiftlik Yönetim ve Otomasyon Sistemi

A web-based university project for the Software Design and Architecture (Yazılım Tasarımı ve Mimarisi) course. The system manages livestock, agricultural activities, inventory, employee tasks, and reports.

**Status:** All 18 planned development tasks are complete. The integrated release on `main` has passed post-merge Backend CI, 455/455 owner-run local automated tests, and the project owner's local manual end-to-end verification. See the [release checklist](docs/delivery/release-checklist.md) and [local verification record](docs/delivery/local-verification-2026-12-21.md) for evidence and remaining delivery steps.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Backend | NestJS, TypeScript |
| Database | PostgreSQL 18 |
| ORM | Prisma |
| API | REST (`/api/v1`), Swagger (`/docs`) |
| Authentication | JWT bearer token, role-based access control (`ADMIN`, `MANAGER`, `WORKER`) |

## Modules

- Authentication and user management (`ADMIN`, `MANAGER`, `WORKER`)
- Animals, health records, and milk/egg production records
- Fields, crop types, planting cycles, and harvest records
- Inventory items, low-stock alerts, and immutable stock movements
- Task assignment, role-based status transitions, and comments
- Dashboard summary, daily harvest/production reports, and employee task report
- Soft-delete archiving and restore for fields, crop types, inventory items, and health records

## Architecture

Modular monolith with layered architecture: Next.js → REST API → NestJS controllers → services/domain → repositories → PostgreSQL. OOP, SOLID, Repository, and Strategy patterns are documented in [docs/architecture/oop-solid.md](docs/architecture/oop-solid.md).

## Repository structure

```text
frontend/     # Next.js application (http://localhost:3001)
backend/      # NestJS application (http://localhost:3000)
docs/         # API contracts, architecture notes and release checklist
README.md
.gitignore
```

## Team

| Role | Responsibility |
|---|---|
| Scrum Master / Architecture coordinator | Planning, UML, documentation, integration and reviews |
| Frontend Developer 1 | Shared UI, authentication, animals and dashboard |
| Frontend Developer 2 | Crops, inventory, tasks and integration QA |
| Backend Developer 1 | Authentication, users and animals |
| Backend Developer 2 | Crops, inventory, tasks and reports |

Database design and API contracts are shared responsibilities.

## Delivery workflow

Task-based development without sprints. See [project issues](https://github.com/AMER240/farm-management-system/issues). Complete the shared foundation first, implement independent modules in parallel, then integrate and verify end-to-end.

## Git workflow

- `main`: stable releases.
- `develop`: integration branch.
- `feature/<area>-<task>`: short-lived task branches from `develop`.
- Open pull requests into `develop`; review and test before merging.
- Merge `develop` into `main` for stable milestones.
- Never commit `.env` files, secrets, or real personal data.

## Local setup (full stack)

Prerequisites: **Node.js 22+**, **npm**, and **Docker** (with Compose plugin).

### 1. Clone and enter the repository

```bash
git clone https://github.com/AMER240/farm-management-system.git
cd farm-management-system
git switch main
```

### 2. Configure and start the seeded backend

Base URL: `http://localhost:3000/api/v1`. Create `backend/.env` from `backend/.env.example` and generate a 32-byte random `JWT_SECRET`:

```bash
cd backend
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Edit `backend/.env` so it contains:

- `DATABASE_URL="postgresql://farm:farm@127.0.0.1:5432/farm_management?schema=public"`
- `JWT_SECRET="<generated-64-char-hex-secret>"`
- `PORT=3000`
- `CORS_ORIGIN="http://localhost:3001"`
- `SEED_DEMO_PASSWORD="<chosen-demo-password>"`

Start PostgreSQL, apply migrations, seed demo data, and launch the API:

```bash
docker compose up -d --wait db
npm ci
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run start:dev
```

Verify the backend is running:
- Health check: `http://localhost:3000/health` (`{"status":"ok"}`)
- Swagger UI: `http://localhost:3000/docs`

### 3. Configure and start the frontend (`http://localhost:3001`)

Open a second terminal in `frontend/`:

```bash
cd frontend
npm ci
cp .env.example .env.local
```

Ensure `frontend/.env.local` contains:

```env
NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
NEXT_PUBLIC_API_MOCKS=false
```

> To work on the UI without running the backend, set `NEXT_PUBLIC_API_MOCKS=true` in `frontend/.env.local` and restart `npm run dev`. Production builds (`npm run build`) never include mock data regardless of this flag.

Start the frontend dev server:

```bash
npm run dev        # http://localhost:3001
```

## Demo accounts and roles

`npm run prisma:seed` creates three demo accounts using the password configured in `SEED_DEMO_PASSWORD` inside `backend/.env` (never store or commit real passwords in the repository):

| Email | Role | Access summary |
|---|---|---|
| `admin@farm.local` | `ADMIN` | Full access, including `/users` account management and all writes/archives |
| `manager@farm.local` | `MANAGER` | All farm reads, writes, archiving/restoring, task assignment/reopening, and reports (no `/users`) |
| `worker@farm.local` | `WORKER` | Read-only farm data; sees and updates only **their own** tasks (forward transitions + comments) |

## Further documentation

- [Backend setup & architecture](backend/README.md)
- [Frontend setup & conventions](frontend/README.md)
- [API contract](docs/api/README.md) and [Frontend handoff](docs/api/frontend-handoff.md)
- [Archiving (soft delete) rules](docs/api/archiving.md)
- [Release & E2E smoke test checklist](docs/delivery/release-checklist.md)
