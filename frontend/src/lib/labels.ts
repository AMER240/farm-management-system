import type { AnimalGender, AnimalStatus, AnimalType, ProductType } from "@/types/animals";
import type { PlantingStatus } from "@/types/crops";
import type { InventoryCategory, InventoryUnit, StockMovementType } from "@/types/inventory";
import type { TaskPriority, TaskStatus } from "@/types/tasks";
import type { Role } from "@/types/users";

// Turkish text and badge colour for every API enum, so each value reads the
// same on all pages. Colours: success = finished or healthy, info = under way,
// warning = needs attention, danger = problem, neutral = no action.

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

export interface StatusLabel {
  label: string;
  tone: Tone;
}

export const roleLabels: Record<Role, string> = {
  ADMIN: "Yönetici",
  MANAGER: "Müdür",
  WORKER: "Çalışan",
};

export const animalTypeLabels: Record<AnimalType, string> = {
  COW: "İnek",
  CHICKEN: "Tavuk",
  SHEEP: "Koyun",
  GOAT: "Keçi",
};

export const animalGenderLabels: Record<AnimalGender, string> = {
  FEMALE: "Dişi",
  MALE: "Erkek",
};

export const animalStatusLabels: Record<AnimalStatus, StatusLabel> = {
  ACTIVE: { label: "Aktif", tone: "success" },
  SICK: { label: "Hasta", tone: "danger" },
  SOLD: { label: "Satıldı", tone: "neutral" },
  DECEASED: { label: "Öldü", tone: "neutral" },
};

export const productTypeLabels: Record<ProductType, string> = {
  MILK: "Süt",
  EGGS: "Yumurta",
};

export const plantingStatusLabels: Record<PlantingStatus, StatusLabel> = {
  PLANTED: { label: "Ekildi", tone: "info" },
  GROWING: { label: "Büyüyor", tone: "info" },
  HARVESTED: { label: "Hasat edildi", tone: "success" },
  CANCELLED: { label: "İptal edildi", tone: "neutral" },
};

export const inventoryCategoryLabels: Record<InventoryCategory, string> = {
  FEED: "Yem",
  SEED: "Tohum",
  FERTILIZER: "Gübre",
  MEDICINE: "İlaç",
  OTHER: "Diğer",
};

export const unitLabels: Record<InventoryUnit, string> = {
  KG: "kg",
  LITER: "litre",
  PIECE: "adet",
};

export const stockMovementTypeLabels: Record<StockMovementType, StatusLabel> = {
  IN: { label: "Giriş", tone: "success" },
  OUT: { label: "Çıkış", tone: "warning" },
};

export const taskStatusLabels: Record<TaskStatus, StatusLabel> = {
  TODO: { label: "Yapılacak", tone: "neutral" },
  IN_PROGRESS: { label: "Devam ediyor", tone: "info" },
  DONE: { label: "Tamamlandı", tone: "success" },
};

export const taskPriorityLabels: Record<TaskPriority, StatusLabel> = {
  LOW: { label: "Düşük", tone: "neutral" },
  MEDIUM: { label: "Orta", tone: "info" },
  HIGH: { label: "Yüksek", tone: "danger" },
};

/** Options for <Select> from any label map above. */
export function toOptions<K extends string>(
  labels: Record<K, string | StatusLabel>,
): { value: K; label: string }[] {
  return (Object.entries(labels) as [K, string | StatusLabel][]).map(([value, entry]) => ({
    value,
    label: typeof entry === "string" ? entry : entry.label,
  }));
}
