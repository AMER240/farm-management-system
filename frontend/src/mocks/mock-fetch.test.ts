import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, setAccessToken } from "@/lib/api/client";
import type { Paginated } from "@/types/common";
import type { CropType, Field, Harvest, Planting } from "@/types/crops";
import type { HarvestReport } from "@/types/reports";
import type { LoginResponse, User } from "@/types/users";
import { resetCropsMocks } from "./crops";
import * as fixtures from "./fixtures";

beforeEach(() => {
  resetCropsMocks();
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
  await expect(api.post("/tasks", {})).rejects.toMatchObject({
    status: 501,
    details: ["No mock for POST /tasks"],
  });
});

describe("crops mock writes, conflicts and roles", () => {
  it("supports creating and updating fields and crop types with 409 duplicate protection", async () => {
    const createdField = await api.post<Field>("/fields", {
      name: "Doğu Tarla",
      area: "14.25",
      location: "Kanal boyu",
    });
    expect(createdField).toMatchObject({ name: "Doğu Tarla", area: "14.25" });

    await expect(
      api.post("/fields", { name: "doğu tarla", area: "5" }),
    ).rejects.toMatchObject({ status: 409 });

    const updatedField = await api.patch<Field>(`/fields/${createdField.id}`, {
      area: "15.5",
    });
    expect(updatedField.area).toBe("15.5");

    const createdCrop = await api.post<CropType>("/crop-types", {
      name: "Arpa",
      expectedGrowthDays: 180,
    });
    expect(createdCrop).toMatchObject({ name: "Arpa", expectedGrowthDays: 180 });

    await expect(
      api.post("/crop-types", { name: "ARPA", expectedGrowthDays: 150 }),
    ).rejects.toMatchObject({ status: 409 });

    const updatedCrop = await api.patch<CropType>(`/crop-types/${createdCrop.id}`, {
      expectedGrowthDays: 190,
    });
    expect(updatedCrop.expectedGrowthDays).toBe(190);
  });

  it("enforces planting overlap, active cycle, cancelled harvest 409s and updates harvest totals", async () => {
    const activeField = fixtures.fields[0]; // Değirmen Altı has active planting
    const idleField = fixtures.fields[1]; // Dere Kenarı has HARVESTED planting (last harvest 2026-09-09)
    const wheat = fixtures.cropTypes[0];

    // Active planting conflict -> 409
    await expect(
      api.post("/plantings", {
        fieldId: activeField.id,
        cropTypeId: wheat.id,
        plantingDate: "2026-12-01",
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Overlap with previous cycle on Dere Kenarı (last harvest 2026-09-09) -> 409
    await expect(
      api.post("/plantings", {
        fieldId: idleField.id,
        cropTypeId: wheat.id,
        plantingDate: "2026-09-05",
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Cancelled planting rejects harvests -> 409
    const cancelledPlanting = fixtures.plantings.find((p) => p.status === "CANCELLED")!;
    await expect(
      api.post(`/plantings/${cancelledPlanting.id}/harvests`, {
        quantity: "100",
        harvestDate: "2026-06-01",
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Valid new planting on idle field + harvest transitions to HARVESTED and totals exactly
    const created = await api.post<Planting>("/plantings", {
      fieldId: idleField.id,
      cropTypeId: wheat.id,
      plantingDate: "2026-10-01",
    });
    expect(created.status).toBe("PLANTED");
    expect(created.expectedHarvestDate).toBe("2027-05-29");

    const harvest = await api.post<Harvest>(`/plantings/${created.id}/harvests`, {
      quantity: "1250.125",
      harvestDate: "2026-11-15",
      notes: "İlk biçim",
    });
    expect(harvest).toMatchObject({ quantity: "1250.125", unit: "KG" });

    const reloaded = await api.get<Planting>(`/plantings/${created.id}`);
    expect(reloaded).toMatchObject({
      status: "HARVESTED",
      harvestCount: 1,
      totalHarvestKg: "1250.125",
    });

    const harvestsPage = await api.get<Paginated<Harvest>>(`/plantings/${created.id}/harvests`);
    expect(harvestsPage.total).toBe(1);
    expect(harvestsPage.items[0].id).toBe(harvest.id);
  });

  it("blocks WORKER role from crop writes with 403 while allowing MANAGER", async () => {
    const workerLogin = await api.post<LoginResponse>("/auth/login", {
      email: "worker@farm.local",
      password: "demo",
    });
    setAccessToken(workerLogin.accessToken);

    await expect(api.post("/fields", { name: "Yeni", area: "10" })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      api.post("/crop-types", { name: "Yulaf", expectedGrowthDays: 90 }),
    ).rejects.toMatchObject({ status: 403 });

    const managerLogin = await api.post<LoginResponse>("/auth/login", {
      email: "manager@farm.local",
      password: "demo",
    });
    setAccessToken(managerLogin.accessToken);

    const created = await api.post<CropType>("/crop-types", {
      name: "Yulaf",
      expectedGrowthDays: 90,
    });
    expect(created.name).toBe("Yulaf");
  });
});
