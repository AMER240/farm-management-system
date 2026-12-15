# Farm Management System – Frontend

Next.js (App Router), React, TypeScript and Tailwind CSS. The interface is in Turkish; code and
documentation are in English.

## Setup

Use Node.js 22.13+ or 24+. Run everything from `frontend/`.

```bash
npm ci
cp .env.example .env.local
npm run dev        # http://localhost:3001
```

The app runs on port 3001 because the backend uses 3000 and its example `CORS_ORIGIN` allows 3001.

| Variable | Meaning |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL including `/api/v1` (default `http://localhost:3000/api/v1`) |
| `NEXT_PUBLIC_API_MOCKS` | `false` calls the real backend; `true` answers requests from `src/mocks` during `npm run dev` |

Both variables are read at compile/build time, so restart `npm run dev` after changing `frontend/.env.local`.
Production builds (`npm run build`) always drop `src/mocks` because `src/lib/api/client.ts` guards
the mock import behind `process.env.NODE_ENV !== "production"`.

## Real backend vs. mock mode

- **Real backend (`NEXT_PUBLIC_API_MOCKS=false`):** Start PostgreSQL and the NestJS API first (see
  the [root setup guide](../README.md#2-configure-and-start-the-seeded-backend)),
  then sign in with `admin@farm.local`, `manager@farm.local` or `worker@farm.local` using the
  `SEED_DEMO_PASSWORD` set in `backend/.env`.
- **Mock mode (`NEXT_PUBLIC_API_MOCKS=true`):** Serves reads, login, and module writes (users,
  animals, health/production records, fields, crop types, plantings/harvests, inventory items/movements,
  tasks/comments, archiving/restore, and reports) in memory from `src/mocks/`. Changes reset on page
  reload. Any non-`wrong` password logs in (`wrong` triggers `401`, and `former@farm.local` tests an
  inactive account).

## Checks

```bash
npm run typecheck
npm run lint
npm test                          # all tests once
npm test -- src/lib/format.test.ts
npm run test:watch
npm run build
```

## Structure

| Path | Content |
|---|---|
| `src/app/(app)/` | Authenticated module pages (`/dashboard`, `/reports`, `/tasks`, `/animals`, `/fields`, `/crop-types`, `/plantings`, `/inventory`, `/users`) |
| `src/components/ui/` | Shared components (`DataTable`, `Modal`, `ConfirmDialog`, `FormError`, `Badge`, `Pagination`, etc.) |
| `src/components/layout/` | `AppShell`, `AuthGate`, sidebar, header, page title |
| `src/lib/api/` | API client, `ApiError` Turkish translations, `useApiQuery` |
| `src/lib/` | Formatting, Turkish labels, navigation, domain rules, `useCanManage` / `useAuthActor` |
| `src/types/` | API types, one file per module |
| `src/mocks/` | Demo data and the development stand-in for the backend |

## Building a page

Run the dev server and open [/ui-kit](http://localhost:3001/ui-kit) to see every shared component.
Its source, `src/app/(app)/ui-kit/ui-kit.tsx`, contains a full list page (filter, table,
pagination), a form in a modal and a confirmation. The page returns 404 in production.

**Loading data.** `useApiQuery` covers loading, errors, changing filters and reloading:

```tsx
const { data, error, isLoading, refetch } = useApiQuery<Paginated<Field>>("/fields", { search, page });
```

**Saving data.** Use `api.post`, `api.patch` or `api.delete`, then `refetch()` and show a toast:

```tsx
await api.patch<Field>(`/fields/${id}`, { name });
refetch();
toast.success("Tarla güncellendi.");
```

Failed calls throw `ApiError`. `message` is Turkish and can be shown as is. `status` tells cases
apart (such as `403`, `404`, `409`, `429`). `details` holds any server text without a translation in
`TRANSLATIONS` (`src/lib/api/errors.ts`). In forms and modals, show the error with `<FormError>`:
toasts appear behind an open modal.

**Forms.** `useForm` holds the values, validation and submit state, and `<ModalForm>` lays out the
buttons and the server error. `src/components/animals/animal-form.tsx` is a complete example.

**Quantities** are decimal strings. Print them with `formatDecimal`, read user input with
`parseDecimalInput`, and never calculate with `Number` (use `BigInt` helpers in `src/lib/format.ts`).

**Dates** are `YYYY-MM-DD`. Print them with `formatDate` and compare with `todayUtc()`, because the
backend validates against the UTC day.

**Enum values** get their Turkish text and badge colour from `src/lib/labels.ts`. `toOptions` turns
the same maps into `<Select>` options.

**Colours** come from the tokens in `src/app/globals.css`, such as `bg-brand` or `text-ink-muted`.

**Archiving (BE-10).** Fields, crop types, inventory items, and health records are archived rather
than physically deleted (`POST .../archive` and `POST .../restore`). Lists default to active rows
(`?archived=false`) and allow switching to archived (`true`) or all (`all`). Archived records remain
readable for history, while operational writes on them (new plantings/harvests on archived fields or
crop types, new stock movements on archived items) are blocked in the UI and return `409` on the API.

## Session and roles

Every page in `src/app/(app)/` sits behind `AuthGate`, which requires a signed-in user and checks
`canOpen(user.role, pathname)` from `src/lib/navigation.ts`. Role helpers (`useCanManage`,
`useAuthActor`) are **fail-closed**: unauthenticated, `401`, loading, or error states always resolve
to read-only (`false` / `null`) and hide write controls.

- `ADMIN`: full access including `/users` management and all writes/archives.
- `MANAGER`: all farm writes, archiving/restoring, task assignment/reopening, and reports (cannot open `/users`).
- `WORKER`: read-only across farm modules; can only view, transition forward (`TODO → IN_PROGRESS → DONE`), and comment on their own assigned tasks.

The token is kept in memory only, so reloading the page signs the user out. Never put it in browser
storage or in a log.
