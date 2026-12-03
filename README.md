# Farm Management System
## Çiftlik Yönetim ve Otomasyon Sistemi

A web-based university project for the Software Design and Architecture (Yazılım Tasarımı ve Mimarisi) course. The system aims to manage livestock, agricultural activities, inventory and employee tasks.

**Status:** Planning and initial setup. Features below are planned, not implemented.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | NestJS, TypeScript |
| Database | PostgreSQL |
| ORM (planned) | Prisma |
| API | REST, Swagger |
| Authentication (planned) | JWT, role-based access control |

## Planned modules

- Authentication and user management (Admin, Manager, Worker)
- Animals, health and production records
- Fields, crops, planting and harvest records
- Inventory and stock movements
- Task assignment and tracking
- Dashboard and reports

## Architecture

Modular monolith with layered architecture: Next.js → REST API → NestJS controllers → services/domain → repositories → PostgreSQL. The project will demonstrate OOP, SOLID, Repository and Strategy patterns where appropriate.

## Repository structure

```text
frontend/     # Next.js application
backend/      # NestJS application
docs/         # Requirements, diagrams and API contracts
README.md
.gitignore
```

## Team

| Role | Responsibility |
|---|---|
| Scrum Master / Architecture coordinator | Planning, UML, documentation, integration and reviews |
| Frontend Developer 1 | Shared UI, authentication, animals and dashboard |
| Frontend Developer 2 | Crops, inventory and tasks |
| Backend Developer 1 | Authentication, users and animals |
| Backend Developer 2 | Crops, inventory, tasks and reports |

Database design and API contracts are shared responsibilities.

## Delivery workflow

Task-based development without sprints. See [backend issues](https://github.com/AMER240/farm-management-system/issues). Complete the shared backend foundation first, implement independent modules in parallel, then integrate and test. Each issue contains its responsible developer and acceptance criteria.

## Git workflow

- `main`: stable releases.
- `develop`: integration branch.
- `feature/<area>-<task>`: short-lived task branches from develop.
- Open pull requests into develop; review and test before merging.
- Merge develop into main for stable milestones.
- Never commit secrets or real personal data.

## Getting started

```bash
git clone https://github.com/AMER240/farm-management-system.git
cd farm-management-system
git switch develop
```

Application initialization and run commands will be documented after the frontend and backend are scaffolded.
