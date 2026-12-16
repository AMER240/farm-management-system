import type { LoginRequest, LoginResponse, User, UserInput } from "@/types/users";
import type { Paginated } from "@/types/common";
import { createAnimal, healthWrites, productionWrites, updateAnimal } from "./animals";
import {
  archiveCropType,
  archiveField,
  createCropType,
  createField,
  createHarvest,
  createPlanting,
  getMockCropTypes,
  getMockFields,
  getMockHarvests,
  getMockPlantings,
  restoreCropType,
  restoreField,
  updateCropType,
  updateField,
  updatePlanting,
} from "./crops";
import {
  archiveInventoryItem,
  createInventoryItem,
  createStockMovement,
  getMockInventoryItems,
  getMockStockMovements,
  restoreInventoryItem,
  updateInventoryItem,
} from "./inventory";
import * as data from "./fixtures";
import { MockError } from "./mock-error";
import { harvestReport, productionReport, summaryReport, tasksReport } from "./reports";
import {
  createTask,
  createTaskComment,
  getTask,
  listTaskComments,
  listTasks,
  updateTask,
  updateTaskStatus,
} from "./tasks";

/**
 * Development stand-in for the backend, used by the API client when
 * NEXT_PUBLIC_API_MOCKS=true. It answers reads, login and the writes of finished
 * modules. Add a write to `routes` while its real endpoint is missing. Changes
 * are lost on reload.
 */

interface MockRequest {
  params: string[];
  query: URLSearchParams;
  body: unknown;
  /** Signed-in user, or null. Only /auth/me requires one. */
  user: User | null;
}

type Handler = (request: MockRequest) => unknown;

const DELAY_MS = process.env.NODE_ENV === "test" ? 0 : 400;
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

function filterArchived<T extends { isArchived: boolean }>(
  items: T[],
  query: URLSearchParams,
): T[] {
  const archived = query.get("archived") ?? "false";
  if (archived === "false") return items.filter((item) => !item.isArchived);
  if (archived === "true") return items.filter((item) => item.isArchived);
  if (archived === "all") return items;
  throw new MockError(400, "archived must be one of false, true, all");
}

function listArchivable<T extends { isArchived: boolean }>(
  source: T[] | (() => T[]),
  filters: Record<string, (item: T, value: string) => boolean> = {},
) {
  return (request: MockRequest) =>
    list(filterArchived(resolveItems(source), request.query), filters)(request);
}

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
    if (!item) throw new MockError(404, "Not found");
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
  if (!user || password === "wrong") throw new MockError(401, "Invalid email or password");
  return { accessToken: TOKEN_PREFIX + user.id, user };
}

function me({ user }: MockRequest): User {
  if (!user) throw new MockError(401, "Missing bearer token");
  return user;
}

function assertEmailIsFree(email: string, exceptId?: string) {
  if (data.users.some((user) => user.email === email && user.id !== exceptId)) {
    throw new MockError(409, "Email is already in use");
  }
}

function createUser({ body }: MockRequest): User {
  const { name, email, role } = body as UserInput;
  assertEmailIsFree(email);
  const now = new Date().toISOString();
  const user = { id: crypto.randomUUID(), name, email, role, active: true, createdAt: now, updatedAt: now };
  data.users.push(user);
  return user;
}

function updateUser(request: MockRequest): User {
  const user = detail(data.users)(request);
  const { name, email, role, active } = request.body as Partial<UserInput & { active: boolean }>;
  if (email) assertEmailIsFree(email, user.id);
  const updated: User = {
    ...user,
    name: name ?? user.name,
    email: email ?? user.email,
    role: role ?? user.role,
    active: active ?? user.active,
    updatedAt: new Date().toISOString(),
  };
  const others = data.users.filter((other) => other.id !== user.id);
  if (![...others, updated].some((u) => u.active && u.role === "ADMIN")) {
    throw new MockError(409, "At least one active ADMIN is required");
  }
  data.users[data.users.indexOf(user)] = updated;
  return updated;
}

const ID = "([^/]+)";

const routes: [method: string, path: string, handler: Handler][] = [
  ["POST", "/auth/login", login],
  ["GET", "/auth/me", me],
  ["GET", "/users", list(data.users, { search: (u, v) => matchesText(`${u.name} ${u.email}`, v) })],
  [
    "GET",
    "/users/assignable",
    ({ query, user }) => {
      if (user && user.role === "WORKER") {
        throw new MockError(403, "Forbidden resource");
      }
      return list(
        () =>
          data.users
            .filter((u) => u.active)
            .map(({ id, name, role }) => ({ id, name, role })),
        { search: (u, v) => matchesText(u.name, v) },
      )({ params: [], query, body: undefined, user });
    },
  ],
  ["GET", `/users/${ID}`, detail(data.users)],
  ["POST", "/users", createUser],
  ["PATCH", `/users/${ID}`, updateUser],

  [
    "GET",
    "/animals",
    list(data.animals, {
      type: (a, v) => a.type === v,
      status: (a, v) => a.status === v,
      tag: (a, v) => matchesText(a.tagNumber, v),
    }),
  ],
  ["POST", "/animals", createAnimal],
  ["GET", `/animals/${ID}`, detail(data.animals)],
  ["PATCH", `/animals/${ID}`, updateAnimal],
  [
    "GET",
    `/animals/${ID}/health-records`,
    (request) =>
      children(filterArchived(data.healthRecords, request.query), (r) => r.animalId)(request),
  ],
  ["POST", `/animals/${ID}/health-records`, healthWrites.create],
  ["PATCH", `/animals/${ID}/health-records/${ID}`, healthWrites.update],
  ["POST", `/animals/${ID}/health-records/${ID}/archive`, healthWrites.archive],
  ["POST", `/animals/${ID}/health-records/${ID}/restore`, healthWrites.restore],
  ["DELETE", `/animals/${ID}/health-records/${ID}`, healthWrites.remove],
  ["GET", `/animals/${ID}/production-records`, children(data.productionRecords, (r) => r.animalId)],
  ["POST", `/animals/${ID}/production-records`, productionWrites.create],
  ["PATCH", `/animals/${ID}/production-records/${ID}`, productionWrites.update],
  ["DELETE", `/animals/${ID}/production-records/${ID}`, productionWrites.remove],

  ["GET", "/fields", listArchivable(getMockFields, { search: (f, v) => matchesText(f.name, v) })],
  ["POST", "/fields", createField],
  ["GET", `/fields/${ID}`, detail(getMockFields)],
  ["PATCH", `/fields/${ID}`, updateField],
  ["POST", `/fields/${ID}/archive`, archiveField],
  ["POST", `/fields/${ID}/restore`, restoreField],
  [
    "GET",
    "/crop-types",
    listArchivable(getMockCropTypes, { search: (c, v) => matchesText(c.name, v) }),
  ],
  ["POST", "/crop-types", createCropType],
  ["GET", `/crop-types/${ID}`, detail(getMockCropTypes)],
  ["PATCH", `/crop-types/${ID}`, updateCropType],
  ["POST", `/crop-types/${ID}/archive`, archiveCropType],
  ["POST", `/crop-types/${ID}/restore`, restoreCropType],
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
        throw new MockError(404, "Planting not found");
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
    listArchivable(getMockInventoryItems, {
      search: (i, v) => matchesText(i.name, v),
      category: (i, v) => i.category === v,
      lowStock: (i, v) => String(i.isLowStock) === v,
    }),
  ],
  ["POST", "/inventory/items", createInventoryItem],
  ["GET", `/inventory/items/${ID}`, detail(getMockInventoryItems)],
  ["PATCH", `/inventory/items/${ID}`, updateInventoryItem],
  ["POST", `/inventory/items/${ID}/archive`, archiveInventoryItem],
  ["POST", `/inventory/items/${ID}/restore`, restoreInventoryItem],
  [
    "GET",
    "/inventory/alerts",
    list(() => getMockInventoryItems().filter((i) => !i.isArchived && i.isLowStock)),
  ],
  [
    "GET",
    "/inventory/movements",
    list(getMockStockMovements, {
      itemId: (m, v) => m.item.id === v,
      type: (m, v) => m.type === v,
      from: (m, v) => m.createdAt.slice(0, 10) >= v,
      to: (m, v) => m.createdAt.slice(0, 10) <= v,
    }),
  ],
  ["POST", "/inventory/movements", createStockMovement],

  ["GET", "/tasks", listTasks],
  ["POST", "/tasks", createTask],
  ["GET", `/tasks/${ID}`, getTask],
  ["PATCH", `/tasks/${ID}`, updateTask],
  ["PATCH", `/tasks/${ID}/status`, updateTaskStatus],
  ["GET", `/tasks/${ID}/comments`, listTaskComments],
  ["POST", `/tasks/${ID}/comments`, createTaskComment],

  ["GET", "/reports/summary", ({ query }) => summaryReport(query)],
  ["GET", "/reports/harvest", ({ query }) => harvestReport(query)],
  ["GET", "/reports/production", ({ query }) => productionReport(query)],
  ["GET", "/reports/tasks", () => tasksReport()],
];

function findUser(init: RequestInit): User | null {
  const token = new Headers(init.headers).get("Authorization")?.replace("Bearer ", "");
  if (!token) return null;
  const user = data.users.find((u) => u.active && token === TOKEN_PREFIX + u.id);
  if (!user) throw new MockError(401, "Invalid or inactive account");
  return user;
}

function json(status: number, body: unknown): Response {
  if (body === undefined) return new Response(null, { status: 204 });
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
      if (!(error instanceof MockError)) throw error;
      return json(error.status, { statusCode: error.status, message: error.message });
    }
  }
  return json(501, { statusCode: 501, message: `No mock for ${method} ${path}` });
}
