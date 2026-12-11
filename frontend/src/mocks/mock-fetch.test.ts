import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, setAccessToken } from "@/lib/api/client";
import type { Paginated } from "@/types/common";
import type { Field } from "@/types/crops";
import type { HarvestReport } from "@/types/reports";
import type { LoginResponse, User } from "@/types/users";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_API_MOCKS", "true");
  vi.stubGlobal("fetch", () => Promise.reject(new Error("mocks must not use the network")));
});
afterEach(() => setAccessToken(null));

it("searches with Turkish letters and paginates", async () => {
  const all = await api.get<Paginated<Field>>("/fields", { query: { limit: 5, page: 3 } });
  expect(all).toMatchObject({ total: 12, page: 3, limit: 5 });
  expect(all.items).toHaveLength(2);

  const found = await api.get<Paginated<Field>>("/fields", { query: { search: "İNCİR" } });
  expect(found.items.map((field) => field.name)).toEqual(["İncirlik"]);
});

it("supports login, the signed-in user and a wrong password", async () => {
  const { accessToken } = await api.post<LoginResponse>("/auth/login", {
    email: "worker@farm.local",
    password: "demo",
  });
  setAccessToken(accessToken);
  await expect(api.get<User>("/auth/me")).resolves.toMatchObject({ role: "WORKER" });
  await expect(
    api.post("/auth/login", { email: "worker@farm.local", password: "wrong" }),
  ).rejects.toMatchObject({ status: 401 });
});

it("fills every day of a report and enforces the 366 day limit", async () => {
  const report = await api.get<HarvestReport>("/reports/harvest");
  expect(report.points).toHaveLength(30);
  await expect(
    api.get("/reports/harvest", { query: { from: "2025-01-01", to: "2026-12-01" } }),
  ).rejects.toMatchObject({ status: 400 });
});

it("answers unknown records and unmocked endpoints with clear errors", async () => {
  await expect(api.get("/fields/nope")).rejects.toMatchObject({ status: 404 });
  await expect(api.post("/fields", {})).rejects.toMatchObject({
    status: 501,
    details: ["No mock for POST /fields"],
  });
});
