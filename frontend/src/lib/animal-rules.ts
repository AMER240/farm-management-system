import type {
  Animal,
  AnimalStatus,
  AnimalType,
  ProductionUnit,
  ProductType,
} from "@/types/animals";
import { parseDecimalInput, todayUtc } from "./format";

// Rules of BE-03 and BE-04 (docs/api/animals.md, docs/api/production.md), checked
// here for quick feedback. The backend decides.

interface Product {
  productType: ProductType;
  unit: ProductionUnit;
}

const MILK: Product = { productType: "MILK", unit: "LITER" };
const EGGS: Product = { productType: "EGGS", unit: "PIECE" };

/** What a species produces. Each has exactly one product, so forms need no choice. */
export const productOf: Record<AnimalType, Product> = {
  COW: MILK,
  SHEEP: MILK,
  GOAT: MILK,
  CHICKEN: EGGS,
};

/** Longest text the backend accepts for each field. */
export const maxLengths = {
  tagNumber: 50,
  name: 100,
  diagnosis: 200,
  treatment: 1000,
  healthNotes: 2000,
  productionNotes: 1000,
} as const;

/**
 * Status changes the backend allows: ACTIVE ↔ SICK, and ACTIVE or SICK to SOLD or
 * DECEASED. SOLD and DECEASED archive the animal and are final.
 */
const nextStatuses: Record<AnimalStatus, AnimalStatus[]> = {
  ACTIVE: ["SICK", "SOLD", "DECEASED"],
  SICK: ["ACTIVE", "SOLD", "DECEASED"],
  SOLD: [],
  DECEASED: [],
};

export function allowedStatusChanges(status: AnimalStatus): AnimalStatus[] {
  return nextStatuses[status];
}

export function isArchivedStatus(status: AnimalStatus): boolean {
  return nextStatuses[status].length === 0;
}

/**
 * An archived (SOLD or DECEASED) animal cannot be edited and gets no new health or
 * production records. Its existing records can still be corrected or deleted.
 */
export function canReceiveRecords({ isArchived }: Pick<Animal, "isArchived">): boolean {
  return !isArchived;
}

/** Message for a required date that may not be in the future, or undefined if it is valid. */
export function getPastDateError(date: string): string | undefined {
  if (!date) return "Tarih seçin.";
  if (date > todayUtc()) return "Tarih bugünden sonra olamaz.";
}

/** Like getPastDateError, and the date may not be before the animal was born. */
export function getRecordDateError(date: string, birthDate: string): string | undefined {
  const error = getPastDateError(date);
  if (error) return error;
  if (date < birthDate) return "Tarih hayvanın doğum tarihinden önce olamaz.";
}

/** Message for text longer than the backend accepts, or undefined if it fits. */
export function getLengthError(text: string, max: number): string | undefined {
  if (text.trim().length > max) return `En fazla ${max} karakter girilebilir.`;
}

/** Message for a produced amount as typed, or undefined if it is valid. */
export function getQuantityError(input: string, unit: ProductionUnit): string | undefined {
  const quantity = parseDecimalInput(input);
  if (quantity === null || /^[0.]+$/.test(quantity)) {
    return unit === "PIECE"
      ? "Sıfırdan büyük bir adet girin."
      : "Sıfırdan büyük bir miktar girin, örneğin 12,5.";
  }
  const [whole, fraction = ""] = quantity.split(".");
  if (unit === "PIECE" && fraction) return "Yumurta adedi tam sayı olmalı.";
  // The backend stores Decimal(12, 3).
  if (fraction.length > 3) return "En fazla 3 ondalık basamak girilebilir.";
  if (whole.replace(/^0+(?=\d)/, "").length > 9) return "Miktar çok büyük.";
}
