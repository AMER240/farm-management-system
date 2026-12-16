import type { Animal, HealthRecord, ProductionRecord } from "@/types/animals";
import type { UserRef } from "@/types/common";
import type { CropType, Field, Harvest, Planting } from "@/types/crops";
import type { InventoryItem, StockMovement } from "@/types/inventory";
import type { Task, TaskComment } from "@/types/tasks";
import type { User } from "@/types/users";

// Invented demo data in the exact shape of the API contract.

const uuid = (group: number, n: number) =>
  `${String(group).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;

const stamps = { createdAt: "2026-11-02T08:00:00.000Z", updatedAt: "2026-11-02T08:00:00.000Z" };

export const users: User[] = [
  { id: uuid(1, 1), name: "Demo Yönetici", email: "admin@farm.local", role: "ADMIN", active: true, ...stamps },
  { id: uuid(1, 2), name: "Demo Müdür", email: "manager@farm.local", role: "MANAGER", active: true, ...stamps },
  { id: uuid(1, 3), name: "Demo Çalışan", email: "worker@farm.local", role: "WORKER", active: true, ...stamps },
  { id: uuid(1, 4), name: "Eski Çalışan", email: "former@farm.local", role: "WORKER", active: false, ...stamps },
];

const refOf = (user: User): UserRef => ({ id: user.id, fullName: user.name });
const manager = refOf(users[1]);
const worker = refOf(users[2]);

const archiveDefaults = { isArchived: false, archivedAt: null };

export const cropTypes: CropType[] = [
  { id: uuid(3, 1), name: "Buğday", expectedGrowthDays: 240, ...archiveDefaults, ...stamps },
  { id: uuid(3, 2), name: "Mısır", expectedGrowthDays: 120, ...archiveDefaults, ...stamps },
  { id: uuid(3, 3), name: "Ayçiçeği", expectedGrowthDays: 110, ...archiveDefaults, ...stamps },
];

const fieldRows: [name: string, area: string, location: string | null][] = [
  ["Değirmen Altı", "12.5", "Ahırın arkası"],
  ["Dere Kenarı", "8", "Köprünün batısı"],
  ["Güney Tarla", "21.75", "Ana yol üzeri"],
  ["Harman Yeri", "4.2", null],
  ["İncirlik", "6.4", "Kuyunun yanı"],
  ["Karşı Yaka", "15", "Derenin karşısı"],
  ["Kuzey Tarla", "1250.5", "Orman sınırı"],
  ["Şeftali Bahçesi", "3.1", null],
  ["Taşlık", "9.8", "Tepe eteği"],
  ["Uzun Tarla", "18.25", "Sulama kanalı boyu"],
  ["Üst Bahçe", "2.6", "Evin arkası"],
  ["Yayla", "32", null],
];

export const plantings: Planting[] = [
  {
    id: uuid(4, 1),
    field: { id: uuid(2, 1), name: "Değirmen Altı" },
    cropType: { id: uuid(3, 1), name: "Buğday" },
    plantingDate: "2026-10-20",
    expectedHarvestDate: "2027-06-17",
    status: "GROWING",
    notes: null,
    harvestCount: 0,
    totalHarvestKg: "0",
    ...stamps,
  },
  {
    id: uuid(4, 2),
    field: { id: uuid(2, 3), name: "Güney Tarla" },
    cropType: { id: uuid(3, 1), name: "Buğday" },
    plantingDate: "2026-11-05",
    expectedHarvestDate: "2027-07-03",
    status: "PLANTED",
    notes: "Geç ekim",
    harvestCount: 0,
    totalHarvestKg: "0",
    ...stamps,
  },
  {
    id: uuid(4, 3),
    field: { id: uuid(2, 2), name: "Dere Kenarı" },
    cropType: { id: uuid(3, 2), name: "Mısır" },
    plantingDate: "2026-05-04",
    expectedHarvestDate: "2026-09-01",
    status: "HARVESTED",
    notes: null,
    harvestCount: 2,
    totalHarvestKg: "18250.5",
    ...stamps,
  },
  {
    id: uuid(4, 4),
    field: { id: uuid(2, 4), name: "Harman Yeri" },
    cropType: { id: uuid(3, 3), name: "Ayçiçeği" },
    plantingDate: "2026-04-10",
    expectedHarvestDate: "2026-07-29",
    status: "CANCELLED",
    notes: "Don zararı nedeniyle iptal edildi",
    harvestCount: 0,
    totalHarvestKg: "0",
    ...stamps,
  },
];

export const harvests: Harvest[] = [
  { id: uuid(5, 2), plantingId: uuid(4, 3), quantity: "6250.5", unit: "KG", harvestDate: "2026-09-09", notes: null, createdAt: "2026-09-09T15:00:00.000Z" },
  { id: uuid(5, 1), plantingId: uuid(4, 3), quantity: "12000", unit: "KG", harvestDate: "2026-09-03", notes: "İlk biçim", createdAt: "2026-09-03T15:00:00.000Z" },
];

export const fields: Field[] = fieldRows.map(([name, area, location], index) => {
  const id = uuid(2, index + 1);
  const active = plantings.find(
    (p) => p.field.id === id && (p.status === "PLANTED" || p.status === "GROWING"),
  );
  return {
    id,
    name,
    area,
    location,
    activePlanting: active
      ? {
          id: active.id,
          cropTypeName: active.cropType.name,
          status: active.status,
          plantingDate: active.plantingDate,
          expectedHarvestDate: active.expectedHarvestDate,
        }
      : null,
    ...archiveDefaults,
    ...stamps,
  };
});

export const inventoryItems: InventoryItem[] = [
  { id: uuid(6, 1), name: "Buğday tohumu", category: "SEED", unit: "KG", minQuantity: "100", currentQuantity: "640", isLowStock: false, ...archiveDefaults, ...stamps },
  { id: uuid(6, 2), name: "Mastitis ilacı", category: "MEDICINE", unit: "PIECE", minQuantity: "10", currentQuantity: "4", isLowStock: true, ...archiveDefaults, ...stamps },
  { id: uuid(6, 3), name: "Sıvı gübre", category: "FERTILIZER", unit: "LITER", minQuantity: "50", currentQuantity: "212.5", isLowStock: false, ...archiveDefaults, ...stamps },
  { id: uuid(6, 4), name: "Süt yemi", category: "FEED", unit: "KG", minQuantity: "500", currentQuantity: "85", isLowStock: true, ...archiveDefaults, ...stamps },
];

export const stockMovements: StockMovement[] = [
  { id: uuid(7, 2), item: { id: uuid(6, 4), name: "Süt yemi", unit: "KG" }, type: "OUT", quantity: "15", balanceAfter: "85", reason: "Sabah yemlemesi", createdBy: manager, createdAt: "2026-12-02T06:15:00.000Z" },
  { id: uuid(7, 1), item: { id: uuid(6, 4), name: "Süt yemi", unit: "KG" }, type: "IN", quantity: "100", balanceAfter: "100", reason: "Açılış stoğu", createdBy: manager, createdAt: "2026-12-01T06:00:00.000Z" },
];

export const tasks: Task[] = [
  { id: uuid(8, 1), title: "Sulama pompasını onar", description: "Conta su kaçırıyor.", status: "IN_PROGRESS", priority: "HIGH", dueDate: "2026-12-05", isOverdue: true, completedAt: null, assignedTo: worker, createdBy: manager, commentCount: 1, ...stamps },
  { id: uuid(8, 2), title: "Süt yemi siparişi ver", description: null, status: "TODO", priority: "MEDIUM", dueDate: null, isOverdue: false, completedAt: null, assignedTo: manager, createdBy: manager, commentCount: 0, ...stamps },
  { id: uuid(8, 3), title: "Ahır temizliği", description: null, status: "DONE", priority: "LOW", dueDate: "2026-12-01", isOverdue: false, completedAt: "2026-12-01T14:00:00.000Z", assignedTo: worker, createdBy: manager, commentCount: 0, ...stamps },
];

export const taskComments: TaskComment[] = [
  { id: uuid(9, 1), taskId: uuid(8, 1), user: worker, content: "Yeni conta sipariş edildi.", createdAt: "2026-12-04T12:20:00.000Z" },
];

export const animals: Animal[] = [
  { id: uuid(10, 1), tagNumber: "TR-0001", name: "Sarıkız", type: "COW", birthDate: "2022-04-11", gender: "FEMALE", status: "ACTIVE", isArchived: false, ...stamps },
  { id: uuid(10, 2), tagNumber: "TR-0002", name: "Benekli", type: "COW", birthDate: "2021-09-30", gender: "FEMALE", status: "SICK", isArchived: false, ...stamps },
  { id: uuid(10, 3), tagNumber: "TR-0103", name: null, type: "CHICKEN", birthDate: "2026-02-14", gender: "FEMALE", status: "ACTIVE", isArchived: false, ...stamps },
  { id: uuid(10, 4), tagNumber: "TR-0210", name: "Duman", type: "GOAT", birthDate: "2023-03-02", gender: "MALE", status: "SOLD", isArchived: true, ...stamps },
];

export const healthRecords: HealthRecord[] = [
  { id: uuid(11, 1), animalId: uuid(10, 2), diagnosis: "Mastitis", treatment: "Antibiyotik, 5 gün", recordDate: "2026-12-03", notes: null, isArchived: false, archivedAt: null, ...stamps },
  { id: uuid(11, 2), animalId: uuid(10, 2), diagnosis: "Yanlış girilen kayıt", treatment: null, recordDate: "2026-11-20", notes: null, isArchived: true, archivedAt: "2026-11-21T08:00:00.000Z", ...stamps },
];

export const productionRecords: ProductionRecord[] = [
  { id: uuid(12, 2), animalId: uuid(10, 1), productType: "MILK", quantity: "19.5", unit: "LITER", recordDate: "2026-12-04", notes: null },
  { id: uuid(12, 1), animalId: uuid(10, 1), productType: "MILK", quantity: "21", unit: "LITER", recordDate: "2026-12-03", notes: null },
];
