import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, setAccessToken } from "@/lib/api/client";
import type { Paginated } from "@/types/common";
import type { CropType, Field, Harvest, Planting } from "@/types/crops";
import type { InventoryItem, StockMovement } from "@/types/inventory";
import type { HarvestReport } from "@/types/reports";
import type { Task, TaskComment } from "@/types/tasks";
import type { AssignableUser, LoginResponse, User } from "@/types/users";
import { resetCropsMocks } from "./crops";
import * as fixtures from "./fixtures";
import { resetInventoryMocks } from "./inventory";
import { resetTasksMocks } from "./tasks";

beforeEach(() => {
  resetCropsMocks();
  resetInventoryMocks();
  resetTasksMocks();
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
  await expect(api.delete("/tasks/nope")).rejects.toMatchObject({
    status: 501,
    details: ["No mock for DELETE /tasks/nope"],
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

describe("tasks and comments mocks (BE-07 rules)", () => {
  it("lists active assignable users for managers and blocks WORKER with 403", async () => {
    const managerLogin = await api.post<LoginResponse>("/auth/login", {
      email: "manager@farm.local",
      password: "demo",
    });
    setAccessToken(managerLogin.accessToken);

    const assignable = await api.get<Paginated<AssignableUser>>("/users/assignable");
    expect(assignable.items.map((u) => u.name)).not.toContain("Eski Çalışan");

    const workerLogin = await api.post<LoginResponse>("/auth/login", {
      email: "worker@farm.local",
      password: "demo",
    });
    setAccessToken(workerLogin.accessToken);
    await expect(api.get("/users/assignable")).rejects.toMatchObject({ status: 403 });
  });

  it("enforces manager task writes, active assignee check, and reopen transitions", async () => {
    const managerLogin = await api.post<LoginResponse>("/auth/login", {
      email: "manager@farm.local",
      password: "demo",
    });
    setAccessToken(managerLogin.accessToken);

    const inactiveUser = fixtures.users.find((u) => !u.active)!;
    const workerUser = fixtures.users.find((u) => u.role === "WORKER" && u.active)!;

    await expect(
      api.post("/tasks", {
        title: "Pasif atama",
        assignedToId: inactiveUser.id,
      }),
    ).rejects.toMatchObject({ status: 400 });

    const created = await api.post<Task>("/tasks", {
      title: "Yem deposunu kontrol et",
      assignedToId: workerUser.id,
      priority: "HIGH",
    });
    expect(created).toMatchObject({ status: "TODO", priority: "HIGH" });

    const inProgress = await api.patch<Task>(`/tasks/${created.id}/status`, {
      status: "IN_PROGRESS",
    });
    expect(inProgress.status).toBe("IN_PROGRESS");

    const done = await api.patch<Task>(`/tasks/${created.id}/status`, { status: "DONE" });
    expect(done.status).toBe("DONE");
    expect(done.completedAt).not.toBeNull();

    // Manager can reopen DONE -> TODO and completedAt clears
    const reopened = await api.patch<Task>(`/tasks/${created.id}/status`, { status: "TODO" });
    expect(reopened.status).toBe("TODO");
    expect(reopened.completedAt).toBeNull();
  });

  it("removes worker access to task details, status and comments after reassignment", async () => {
    const manager = await api.post<LoginResponse>("/auth/login", {
      email: "manager@farm.local",
      password: "demo",
    });
    const worker = await api.post<LoginResponse>("/auth/login", {
      email: "worker@farm.local",
      password: "demo",
    });
    setAccessToken(manager.accessToken);
    const task = await api.post<Task>("/tasks", {
      title: "Depo kontrolü",
      assignedToId: worker.user.id,
    });
    const path = `/tasks/${task.id}`;
    setAccessToken(worker.accessToken);
    await api.post(`${path}/comments`, { content: "Başladım" });
    await expect(api.patch(path, { title: "Yeni ad" })).rejects.toMatchObject({ status: 403 });

    setAccessToken(manager.accessToken);
    await api.patch(path, { assignedToId: manager.user.id });
    setAccessToken(worker.accessToken);
    const list = await api.get<Paginated<Task>>("/tasks");
    expect(list.items.map((item) => item.id)).not.toContain(task.id);
    await expect(api.get(path)).rejects.toMatchObject({
      status: 403,
      message: "Yalnızca size atanan görevlere erişebilirsiniz.",
    });
    await expect(api.get(`${path}/comments`)).rejects.toMatchObject({ status: 403 });
    await expect(api.post(`${path}/comments`, { content: "Bitti" })).rejects.toMatchObject({
      status: 403,
    });
    await expect(api.patch(`${path}/status`, { status: "IN_PROGRESS" })).rejects.toMatchObject({
      status: 403,
    });
  });

  it("restricts WORKER to own tasks, forward transitions, and own comments", async () => {
    const workerLogin = await api.post<LoginResponse>("/auth/login", {
      email: "worker@farm.local",
      password: "demo",
    });
    setAccessToken(workerLogin.accessToken);

    const ownTask = fixtures.tasks[0]; // assigned to worker, IN_PROGRESS
    const managerTask = fixtures.tasks[1]; // assigned to manager, TODO
    const ownDoneTask = fixtures.tasks[2]; // assigned to worker, DONE

    // GET /tasks returns only worker's tasks even if another assignedToId is passed
    const list = await api.get<Paginated<Task>>("/tasks", {
      query: { assignedToId: managerTask.assignedTo.id },
    });
    expect(list.items.every((t) => t.assignedTo.id === workerLogin.user.id)).toBe(true);

    // Worker cannot create, edit, or access manager's task
    await expect(
      api.post("/tasks", { title: "Yasak", assignedToId: workerLogin.user.id }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(api.get(`/tasks/${managerTask.id}`)).rejects.toMatchObject({ status: 403 });
    await expect(
      api.patch(`/tasks/${managerTask.id}/status`, { status: "IN_PROGRESS" }),
    ).rejects.toMatchObject({ status: 403 });

    // Worker cannot reopen DONE task -> 409
    await expect(
      api.patch(`/tasks/${ownDoneTask.id}/status`, { status: "TODO" }),
    ).rejects.toMatchObject({ status: 409 });

    // Worker can complete own IN_PROGRESS task and comment on it
    const completed = await api.patch<Task>(`/tasks/${ownTask.id}/status`, { status: "DONE" });
    expect(completed.status).toBe("DONE");

    const comment = await api.post<TaskComment>(`/tasks/${ownTask.id}/comments`, {
      content: "Pompa test edildi.",
    });
    expect(comment.content).toBe("Pompa test edildi.");
    const comments = await api.get<Paginated<TaskComment>>(`/tasks/${ownTask.id}/comments`);
    expect(comments.items.map((c) => c.content)).toEqual([
      "Yeni conta sipariş edildi.",
      "Pompa test edildi.",
    ]);
  });
});

describe("inventory mock writes, 409 conflicts and roles", () => {
  it("creates and updates items without direct balance editing and blocks unit change after movements", async () => {
    // Rejects direct currentQuantity on create
    await expect(
      api.post("/inventory/items", {
        name: "Yeni Yem",
        category: "FEED",
        unit: "KG",
        currentQuantity: "100",
      }),
    ).rejects.toMatchObject({ status: 400 });

    // Rejects fractional minQuantity for PIECE
    await expect(
      api.post("/inventory/items", {
        name: "Kulak Küpesi",
        category: "OTHER",
        unit: "PIECE",
        minQuantity: "2.5",
      }),
    ).rejects.toMatchObject({ status: 400 });

    const created = await api.post<InventoryItem>("/inventory/items", {
      name: "Kulak Küpesi",
      category: "OTHER",
      unit: "PIECE",
      minQuantity: "10",
    });
    expect(created).toMatchObject({
      name: "Kulak Küpesi",
      currentQuantity: "0",
      isLowStock: true,
    });

    // Rejects duplicate name
    await expect(
      api.post("/inventory/items", { name: "kulak küpesi", category: "OTHER", unit: "PIECE" }),
    ).rejects.toMatchObject({ status: 409 });

    // Item with existing movements (Süt yemi) cannot change unit -> 409
    const feed = fixtures.inventoryItems[3];
    await expect(
      api.patch(`/inventory/items/${feed.id}`, { unit: "LITER" }),
    ).rejects.toMatchObject({
      status: 409,
      message: "Stok hareketi bulunan ürünün birimi değiştirilemez.",
    });

    // Rejects direct currentQuantity on patch
    await expect(
      api.patch(`/inventory/items/${feed.id}`, { currentQuantity: "999" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("handles IN/OUT movements, updates alerts, enforces PIECE integer and 409 insufficient stock", async () => {
    const medicine = fixtures.inventoryItems[1]; // Mastitis ilacı: PIECE, current 4, min 10

    // PIECE rejects fractional movement quantity -> 400
    await expect(
      api.post("/inventory/movements", {
        itemId: medicine.id,
        type: "IN",
        quantity: "1.5",
        reason: "Deneme",
      }),
    ).rejects.toMatchObject({ status: 400 });

    // OUT exceeding available balance -> 409
    await expect(
      api.post("/inventory/movements", {
        itemId: medicine.id,
        type: "OUT",
        quantity: "5",
        reason: "Aşırı çıkış",
      }),
    ).rejects.toMatchObject({
      status: 409,
      details: ["Insufficient stock: requested 5, available 4"],
    });

    // IN brings stock above minQuantity -> removes from alerts
    const inMove = await api.post<StockMovement>("/inventory/movements", {
      itemId: medicine.id,
      type: "IN",
      quantity: "10",
      reason: "Tedarik",
    });
    expect(inMove.balanceAfter).toBe("14");

    const updated = await api.get<InventoryItem>(`/inventory/items/${medicine.id}`);
    expect(updated).toMatchObject({ currentQuantity: "14", isLowStock: false });

    const alertsAfterIn = await api.get<Paginated<InventoryItem>>("/inventory/alerts");
    expect(alertsAfterIn.items.some((i) => i.id === medicine.id)).toBe(false);

    // OUT brings stock back to <= minQuantity -> re-appears in alerts
    const outMove = await api.post<StockMovement>("/inventory/movements", {
      itemId: medicine.id,
      type: "OUT",
      quantity: "4",
      reason: "Tedavi",
    });
    expect(outMove.balanceAfter).toBe("10");

    const alertsAfterOut = await api.get<Paginated<InventoryItem>>("/inventory/alerts");
    expect(alertsAfterOut.items.some((i) => i.id === medicine.id)).toBe(true);
  });

  it("blocks WORKER role from inventory writes with 403", async () => {
    const workerLogin = await api.post<LoginResponse>("/auth/login", {
      email: "worker@farm.local",
      password: "demo",
    });
    setAccessToken(workerLogin.accessToken);

    await expect(
      api.post("/inventory/items", { name: "Test", category: "OTHER", unit: "KG" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      api.post("/inventory/movements", {
        itemId: fixtures.inventoryItems[0].id,
        type: "IN",
        quantity: "5",
        reason: "Deneme",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("BE-10 archiving and restore rules in mocks", () => {
  it("supports archive/restore, ?archived=false|true|all, and blocks operations on archived fields/crop-types/items", async () => {
    const activeField = fixtures.fields[0]; // Değirmen Altı has active planting
    const idleField = fixtures.fields[1]; // Dere Kenarı has HARVESTED planting
    const crop = fixtures.cropTypes[0];
    const feed = fixtures.inventoryItems[3]; // Süt yemi (isLowStock: true)

    // Field with active planting cannot be archived -> 409
    await expect(api.post(`/fields/${activeField.id}/archive`)).rejects.toMatchObject({
      status: 409,
    });

    // Idle field can be archived and stays readable via GET /fields/:id
    const archivedField = await api.post<Field>(`/fields/${idleField.id}/archive`);
    expect(archivedField.isArchived).toBe(true);
    expect(archivedField.archivedAt).not.toBeNull();
    await expect(api.get<Field>(`/fields/${idleField.id}`)).resolves.toMatchObject({
      id: idleField.id,
      isArchived: true,
    });

    // Default list hides archived; ?archived=true shows only archived; invalid -> 400
    const activeFields = await api.get<Paginated<Field>>("/fields");
    expect(activeFields.items.some((f) => f.id === idleField.id)).toBe(false);
    const archivedFields = await api.get<Paginated<Field>>("/fields", {
      query: { archived: "true" },
    });
    expect(archivedFields.items.map((f) => f.id)).toEqual([idleField.id]);
    await expect(api.get("/fields", { query: { archived: "bad" } })).rejects.toMatchObject({
      status: 400,
    });

    // Archived field blocks new plantings and harvests -> 409
    await expect(
      api.post("/plantings", {
        fieldId: idleField.id,
        cropTypeId: crop.id,
        plantingDate: "2026-10-01",
      }),
    ).rejects.toMatchObject({ status: 409 });

    const harvestedPlanting = fixtures.plantings[2]; // on Dere Kenarı
    await expect(
      api.post(`/plantings/${harvestedPlanting.id}/harvests`, {
        quantity: "100",
        harvestDate: "2026-10-01",
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Restore field makes it active again
    const restoredField = await api.post<Field>(`/fields/${idleField.id}/restore`);
    expect(restoredField).toMatchObject({ isArchived: false, archivedAt: null });

    // Crop type archive/restore and 409 on new planting
    const archivedCrop = await api.post<CropType>(`/crop-types/${crop.id}/archive`);
    expect(archivedCrop.isArchived).toBe(true);
    await expect(api.get<CropType>(`/crop-types/${crop.id}`)).resolves.toMatchObject({
      isArchived: true,
    });
    await expect(
      api.post("/plantings", {
        fieldId: idleField.id,
        cropTypeId: crop.id,
        plantingDate: "2026-10-01",
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(api.post<CropType>(`/crop-types/${crop.id}/restore`)).resolves.toMatchObject({
      isArchived: false,
    });

    // Inventory item archive clears isLowStock, removes from alerts, and blocks movements -> 409
    const archivedFeed = await api.post<InventoryItem>(`/inventory/items/${feed.id}/archive`);
    expect(archivedFeed).toMatchObject({ isArchived: true, isLowStock: false });
    const alertsAfterArchive = await api.get<Paginated<InventoryItem>>("/inventory/alerts");
    expect(alertsAfterArchive.items.some((i) => i.id === feed.id)).toBe(false);
    await expect(
      api.post("/inventory/movements", {
        itemId: feed.id,
        type: "IN",
        quantity: "10",
        reason: "Deneme",
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Restore brings low-stock item back to alerts
    const restoredFeed = await api.post<InventoryItem>(`/inventory/items/${feed.id}/restore`);
    expect(restoredFeed).toMatchObject({ isArchived: false, isLowStock: true });

    // WORKER cannot archive or restore
    const workerLogin = await api.post<LoginResponse>("/auth/login", {
      email: "worker@farm.local",
      password: "demo",
    });
    setAccessToken(workerLogin.accessToken);
    await expect(api.post(`/fields/${idleField.id}/archive`)).rejects.toMatchObject({ status: 403 });
    await expect(api.post(`/crop-types/${crop.id}/archive`)).rejects.toMatchObject({ status: 403 });
    await expect(api.post(`/inventory/items/${feed.id}/archive`)).rejects.toMatchObject({
      status: 403,
    });
  });
});
