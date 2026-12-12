import { ApiError } from "@/lib/api/errors";
import type { LoginRequest, LoginResponse, User } from "@/types/users";
import type { Paginated } from "@/types/common";
import {
  createCropType,
  createField,
  createHarvest,
  createPlanting,
  getMockCropTypes,
  getMockFields,
  getMockHarvests,
  getMockPlantings,
  updateCropType,
  updateField,
  updatePlanting,
} from "./crops";
import * as data from "./fixtures";
import { harvestReport, productionReport, summaryReport } from "./reports";

/**
 * Development stand-in for the backend, used by the API client when
 * NEXT_PUBLIC_API_MOCKS=true. It answers reads and login only: modules can add
 * their writes to `routes` while they wait for the real endpoints.
 */

interface MockRequest {
  params: string[];
  query: URLSearchParams;
  body: unknown;
  /** Signed-in user, or null: reads work without login so pages can be built before FE-02. */
  user: User | null;
}

type Handler = (request: MockRequest) => unknown;

const DELAY_MS = 400;
const TOKEN_PREFIX = "mock-token:";

const matchesText = (text: string, search: string) =>
  text.toLocaleLowerCase("tr").includes(search.toLocaleLowerCase("tr"));

function paginate<T>(items: T[], query: URLSearchParams): Paginated<T> {
  const page = Number(query.get("page") ?? 1);
  const limit = Number(query.get("limit") ?? 20);
  return {
    items: items.slice((page - 1) * limit, page * limit),
    total: items.length,
    page,
    limit,
  };
}

const resolveItems = <T>(source: T[] | (() => T[])): T[] =>
  typeof source === "function" ? source() : source;

/**
 * List endpoint. Each filter runs only when its query parameter is present;
 * parameters without a filter here are ignored.
 */
function list<T>(
  source: T[] | (() => T[]),
  filters: Record<string, (item: T, value: string) => boolean> = {},
) {
  return ({ query }: MockRequest) =>
    paginate(
      resolveItems(source).filter((item) =>
        Object.entries(filters).every(([name, matches]) => {
          const value = query.get(name);
          return value === null || matches(item, value);
        }),
      ),
      query,
    );
}

function detail<T extends { id: string }>(source: T[] | (() => T[])) {
  return ({ params }: MockRequest) => {
    const item = resolveItems(source).find(({ id }) => id === params[0]);
    if (!item) throw new ApiError(404, ["Not found"]);
    return item;
  };
}

/** Nested list such as /tasks/:id/comments. */
function children<T>(source: T[] | (() => T[]), parentId: (item: T) => string) {
  return ({ params, query }: MockRequest) =>
    paginate(
      resolveItems(source).filter((item) => parentId(item) === params[0]),
      query,
    );
}

function login({ body }: MockRequest): LoginResponse {
  const { email, password } = body as LoginRequest;
  const user = data.users.find((u) => u.email === email.trim().toLowerCase() && u.active);
  // Any password works except "wrong", which lets the error be tried out.
  if (!user || password === "wrong") throw new ApiError(401, ["Invalid email or password"]);
  return { accessToken: TOKEN_PREFIX + user.id, user };
}

function me({ user }: MockRequest): User {
  if (!user) throw new ApiError(401, ["Missing bearer token"]);
  return user;
}

const ID = "([^/]+)";

const routes: [method: string, path: string, handler: Handler][] = [
  ["POST", "/auth/login", login],
  ["GET", "/auth/me", me],
  ["GET", "/users", list(data.users, { search: (u, v) => matchesText(`${u.name} ${u.email}`, v) })],
  [
    "GET",
    "/users/assignable",
    list(
      data.users.filter((u) => u.active).map(({ id, name, role }) => ({ id, name, role })),
      { search: (u, v) => matchesText(u.name, v) },
    ),
  ],
  ["GET", `/users/${ID}`, detail(data.users)],

  [
    "GET",
    "/animals",
    list(data.animals, {
      type: (a, v) => a.type === v,
      status: (a, v) => a.status === v,
      tag: (a, v) => matchesText(a.tagNumber, v),
    }),
  ],
  ["GET", `/animals/${ID}`, detail(data.animals)],
  ["GET", `/animals/${ID}/health-records`, children(data.healthRecords, (r) => r.animalId)],
  ["GET", `/animals/${ID}/production-records`, children(data.productionRecords, (r) => r.animalId)],

  ["GET", "/fields", list(getMockFields, { search: (f, v) => matchesText(f.name, v) })],
  ["POST", "/fields", createField],
  ["GET", `/fields/${ID}`, detail(getMockFields)],
  ["PATCH", `/fields/${ID}`, updateField],
  ["GET", "/crop-types", list(getMockCropTypes, { search: (c, v) => matchesText(c.name, v) })],
  ["POST", "/crop-types", createCropType],
  ["PATCH", `/crop-types/${ID}`, updateCropType],
  [
    "GET",
    "/plantings",
    list(getMockPlantings, {
      fieldId: (p, v) => p.field.id === v,
      cropTypeId: (p, v) => p.cropType.id === v,
      status: (p, v) => p.status === v,
      from: (p, v) => p.plantingDate >= v,
      to: (p, v) => p.plantingDate <= v,
    }),
  ],
  ["POST", "/plantings", createPlanting],
  ["GET", `/plantings/${ID}`, detail(getMockPlantings)],
  ["PATCH", `/plantings/${ID}`, updatePlanting],
  [
    "GET",
    `/plantings/${ID}/harvests`,
    ({ params, query }) => {
      if (!getMockPlantings().some((p) => p.id === params[0])) {
        throw new ApiError(404, ["Planting not found"]);
      }
      return paginate(
        getMockHarvests().filter((h) => h.plantingId === params[0]),
        query,
      );
    },
  ],
  ["POST", `/plantings/${ID}/harvests`, createHarvest],

  [
    "GET",
    "/inventory/items",
    list(data.inventoryItems, {
      search: (i, v) => matchesText(i.name, v),
      category: (i, v) => i.category === v,
      lowStock: (i, v) => String(i.isLowStock) === v,
    }),
  ],
  ["GET", `/inventory/items/${ID}`, detail(data.inventoryItems)],
  ["GET", "/inventory/alerts", list(data.inventoryItems.filter((i) => i.isLowStock))],
  [
    "GET",
    "/inventory/movements",
    list(data.stockMovements, {
      itemId: (m, v) => m.item.id === v,
      type: (m, v) => m.type === v,
      from: (m, v) => m.createdAt.slice(0, 10) >= v,
      to: (m, v) => m.createdAt.slice(0, 10) <= v,
    }),
  ],

  [
    "GET",
    "/tasks",
    list(data.tasks, {
      status: (t, v) => t.status === v,
      priority: (t, v) => t.priority === v,
      assignedToId: (t, v) => t.assignedTo.id === v,
      dueFrom: (t, v) => t.dueDate !== null && t.dueDate >= v,
      dueTo: (t, v) => t.dueDate !== null && t.dueDate <= v,
      overdue: (t, v) => String(t.isOverdue) === v,
    }),
  ],
  ["GET", `/tasks/${ID}`, detail(data.tasks)],
  ["GET", `/tasks/${ID}/comments`, children(data.taskComments, (c) => c.taskId)],

  ["GET", "/reports/summary", ({ query }) => summaryReport(query)],
  ["GET", "/reports/harvest", ({ query }) => harvestReport(query)],
  ["GET", "/reports/production", ({ query }) => productionReport(query)],
];

function findUser(init: RequestInit): User | null {
  const token = new Headers(init.headers).get("Authorization")?.replace("Bearer ", "");
  return data.users.find((user) => token === TOKEN_PREFIX + user.id) ?? null;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function mockFetch(url: string, init: RequestInit = {}): Promise<Response> {
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  init.signal?.throwIfAborted();

  const { pathname, searchParams } = new URL(url);
  const path = pathname.replace(/^\/api\/v1/, "");
  const method = init.method ?? "GET";

  for (const [routeMethod, pattern, handler] of routes) {
    const match = routeMethod === method ? new RegExp(`^${pattern}$`).exec(path) : null;
    if (!match) continue;
    try {
      const result = handler({
        params: match.slice(1),
        query: searchParams,
        body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
        user: findUser(init),
      });
      return json(200, result);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return json(error.status, { statusCode: error.status, message: error.details });
    }
  }
  return json(501, { statusCode: 501, message: `No mock for ${method} ${path}` });
}
