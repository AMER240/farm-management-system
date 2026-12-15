import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, setAccessToken, setUnauthorizedHandler, toQueryString } from "./client";

const fetchMock = vi.fn<typeof fetch>();

const respond = (status: number, body?: unknown) =>
  fetchMock.mockResolvedValueOnce(
    new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => setAccessToken(null));

it("builds query strings without empty filters", () => {
  expect(toQueryString({ page: 2, search: "", status: undefined, lowStock: false })).toBe(
    "?page=2&lowStock=false",
  );
  expect(toQueryString({})).toBe("");
});

describe("requests", () => {
  it("sends the bearer token only after it is set", async () => {
    respond(200, {});
    await api.get("/fields", { query: { page: 1 } });
    respond(200, {});
    setAccessToken("abc");
    await api.get("/fields");

    expect(fetchMock.mock.calls[0][0]).toBe("http://api.test/api/v1/fields?page=1");
    expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty("Authorization");
    expect(fetchMock.mock.calls[1][1]?.headers).toHaveProperty("Authorization", "Bearer abc");
  });

  it("sends JSON and keeps decimals as strings", async () => {
    respond(201, { quantity: "0.10" });
    await expect(api.post("/inventory/movements", { quantity: "0.10" })).resolves.toEqual({
      quantity: "0.10",
    });
    expect(fetchMock.mock.calls[0][1]?.body).toBe('{"quantity":"0.10"}');
  });

  it("accepts an empty 204 response", async () => {
    respond(204);
    await expect(api.delete("/animals/1/health-records/2")).resolves.toBeUndefined();
  });
});

describe("errors", () => {
  it("collects validation messages from a 400", async () => {
    respond(400, { statusCode: 400, message: ["area must be positive", "name is required"] });
    await expect(api.post("/fields", {})).rejects.toMatchObject({
      status: 400,
      details: ["area must be positive", "name is required"],
    });
  });

  it.each([
    [403, "Bu işlem için yetkiniz yok."],
    [404, "Aradığınız kayıt bulunamadı."],
    [409, "İşlem mevcut kayıtlarla çakışıyor."],
    [429, "Çok fazla giriş denemesi yapıldı. Lütfen biraz bekleyip yeniden deneyin."],
    [500, "Beklenmeyen bir hata oluştu. Yeniden deneyin."],
  ])("explains %i in Turkish", async (status, message) => {
    respond(status, { message: "server text" });
    await expect(api.get("/x")).rejects.toMatchObject({ status, message });
  });

  it("reports an unreachable server as status 0", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(api.get("/x")).rejects.toMatchObject({ name: "ApiError", status: 0 });
  });

  it("survives an HTML error page", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    await expect(api.get("/x")).rejects.toMatchObject({ name: "ApiError", status: 502 });
  });
});

describe("unauthorized handler", () => {
  it("runs when a session is rejected, but not for a failed login", async () => {
    const handler = vi.fn();
    const unsubscribe = setUnauthorizedHandler(handler);

    respond(401, { message: "Invalid email or password" });
    await expect(api.post("/auth/login", {})).rejects.toMatchObject({ status: 401 });
    expect(handler).not.toHaveBeenCalled();

    setAccessToken("expired");
    respond(401, { message: "Invalid or expired token" });
    await expect(api.get("/fields")).rejects.toMatchObject({ status: 401 });
    expect(handler).toHaveBeenCalledOnce();

    unsubscribe();
  });

  it("ignores a late 401 that belongs to a previous token", async () => {
    const handler = vi.fn();
    const unsubscribe = setUnauthorizedHandler(handler);
    const pending = Promise.withResolvers<Response>();
    fetchMock.mockReturnValueOnce(pending.promise);

    setAccessToken("old");
    const request = api.get("/fields");
    setAccessToken("new");
    pending.resolve(new Response("{}", { status: 401 }));

    await expect(request).rejects.toMatchObject({ status: 401 });
    expect(handler).not.toHaveBeenCalled();
    unsubscribe();
  });
});
