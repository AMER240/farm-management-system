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
| `NEXT_PUBLIC_API_URL` | Backend base URL including `/api/v1` |
| `NEXT_PUBLIC_API_MOCKS` | `true` answers requests from `src/mocks` instead of the backend |

Both are read at build time, so restart `npm run dev` after changing them.

## Checks

```bash
npm run lint
npm run typecheck
npm test                          # all tests once
npm test -- src/lib/format.test.ts
npm run test:watch
npm run build
```

## Structure

| Path | Content |
|---|---|
| `src/app/(app)/` | Pages inside the sidebar layout. Module pages are placeholders until their issue is done. |
| `src/components/ui/` | Shared components |
| `src/components/layout/` | Sidebar, header, page title |
| `src/lib/api/` | API client, errors, `useApiQuery` |
| `src/lib/` | Formatting, Turkish labels, menu |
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
apart, for example 409. `details` holds the server's English text. Add a Turkish text for a specific
server message to `TRANSLATIONS` in `src/lib/api/errors.ts`. In forms and modals, show the error with
`<FormError>`: toasts appear behind an open modal.

**Forms.** `useForm` holds the values, validation and submit state, and `<ModalForm>` lays out the
buttons and the server error. `src/components/animals/animal-form.tsx` is a complete example.

**Quantities** are decimal strings. Print them with `formatDecimal`, read user input with
`parseDecimalInput`, and do not calculate with `Number`.

**Dates** are `YYYY-MM-DD`. Print them with `formatDate` and compare with `todayUtc()`, because the
backend validates against the UTC day.

**Enum values** get their Turkish text and badge colour from `src/lib/labels.ts`. `toOptions` turns
the same maps into `<Select>` options.

**Colours** come from the tokens in `src/app/globals.css`, such as `bg-brand` or `text-ink-muted`.

## Mock data

With `NEXT_PUBLIC_API_MOCKS=true` the client answers GET requests, login and the user and animal
forms from `src/mocks`. Other writes return 501 until a module adds a handler to `routes` in
`src/mocks/mock-fetch.ts`. Changes are lost when the page reloads. Sign in as
`admin@farm.local`, `manager@farm.local` or `worker@farm.local` with any password; the password
`wrong` triggers the login error. Production builds leave the mocks out, whatever the flag says.

Animal, health and production types follow issues #3 and #4, because that part of the backend does
not exist yet. When it does, check against Swagger:

- the `gender` values, which the issues do not list
- the product name: the issue says `EGGS`, the reports document says `EGG`
- the filter names of `GET /animals` (`type`, `status`, `tag`)
- that new animals start as `ACTIVE` and that records are listed newest first
- the error messages, to add Turkish texts for a duplicate tag and refused status changes

## Session and roles

Every page in `src/app/(app)/` requires login. `useCurrentUser()` returns the signed-in user there;
use its `role` to hide actions the user may not take. `src/lib/navigation.ts` lists the menu and
the roles that may open each page. These checks are for usability only: the backend decides.

The token is kept in memory, so reloading the page signs the user out. Never put it in browser
storage or in a log.
