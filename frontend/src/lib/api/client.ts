import { ApiError, parseErrorDetails } from "./errors";

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

interface RequestOptions {
  query?: QueryParams;
  signal?: AbortSignal;
}

// The token lives in memory only, so a page reload requires a new login.
let accessToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

/** Called after login (token) and logout (null). */
export function setAccessToken(token: string | null): void {
  if (typeof window === "undefined") {
    // On the server this module is shared by every visitor.
    throw new Error("setAccessToken can only be used in the browser");
  }
  accessToken = token;
}

/** Registers what happens when a signed-in session is rejected with 401. Returns an unsubscribe. */
export function setUnauthorizedHandler(handler: () => void): () => void {
  onUnauthorized = handler;
  return () => {
    if (onUnauthorized === handler) onUnauthorized = null;
  };
}

/** Builds "?a=1&b=2", leaving out empty values so that blank filters are not sent. */
export function toQueryString(query: QueryParams = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

async function send(url: string, init: RequestInit): Promise<Response> {
  // NODE_ENV is inlined at build time, so production builds drop this branch.
  if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_API_MOCKS === "true") {
    const { mockFetch } = await import("@/mocks/mock-fetch");
    return mockFetch(url, init);
  }
  return fetch(url, init);
}

async function request<T>(
  method: string,
  path: string,
  body: unknown,
  { query, signal }: RequestOptions = {},
): Promise<T> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
  if (!baseUrl) throw new Error("NEXT_PUBLIC_API_URL is not set (see .env.example)");

  const token = accessToken;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  let text: string;
  try {
    response = await send(`${baseUrl}${path}${toQueryString(query)}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0);
  }

  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    // Not JSON, e.g. an HTML error page from a proxy.
    throw new ApiError(response.ok ? -1 : response.status);
  }

  if (!response.ok) {
    // A 401 without a token is a failed login. One for an older token must not
    // end a session that has started since.
    if (response.status === 401 && token && token === accessToken) onUnauthorized?.();
    throw new ApiError(response.status, parseErrorDetails(data));
  }
  return data as T;
}

/** Typed API client. Paths are relative to /api/v1, e.g. `api.get<Field>("/fields/123")`. */
export const api = {
  get: <T>(path: string, options?: RequestOptions) => request<T>("GET", path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>("POST", path, body, options),
  patch: <T>(path: string, body: unknown, options?: RequestOptions) =>
    request<T>("PATCH", path, body, options),
  delete: <T = void>(path: string, options?: RequestOptions) =>
    request<T>("DELETE", path, undefined, options),
};
