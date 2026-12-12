import type { Animal, AnimalType, ProductionUnit, ProductType } from "@/types/animals";
import { parseDecimalInput, todayUtc } from "./format";

// Rules of issues #3 and #4, checked here for quick feedback. The backend decides.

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

export function canProduce({ status }: Pick<Animal, "status">): boolean {
  return status !== "SOLD" && status !== "DECEASED";
}

/** Message for a required date that may not be in the future, or undefined if it is valid. */
export function getPastDateError(date: string): string | undefined {
  if (!date) return "Tarih seçin.";
  if (date > todayUtc()) return "Tarih bugünden sonra olamaz.";
}

/** Message for a produced amount as typed, or undefined if it is valid. */
export function getQuantityError(input: string, unit: ProductionUnit): string | undefined {
  const quantity = parseDecimalInput(input);
  if (quantity === null || /^[0.]+$/.test(quantity)) {
    return unit === "PIECE"
      ? "Sıfırdan büyük bir adet girin."
      : "Sıfırdan büyük bir miktar girin, örneğin 12,5.";
  }
  if (unit === "PIECE" && quantity.includes(".")) return "Yumurta adedi tam sayı olmalı.";
}
