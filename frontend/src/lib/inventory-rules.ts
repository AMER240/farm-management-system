import {
  compareDecimalStrings,
  formatDecimal,
  normalizeDecimalString,
  parseDecimalInput,
} from "@/lib/format";
import { unitLabels } from "@/lib/labels";
import type { DecimalString } from "@/types/common";
import type { InventoryUnit, StockMovementType } from "@/types/inventory";

export const INVENTORY_SCALE = 3;
export const INVENTORY_MAX_INTEGER_DIGITS = 11;

/** True when a normalized decimal string represents an integer (no fractional part). */
export function isWholeDecimal(value: DecimalString): boolean {
  const normalized = normalizeDecimalString(value);
  return !normalized.includes(".");
}

/** Low stock: current quantity is at or below minimum quantity (exact decimal comparison). */
export function isLowStock(currentQuantity: DecimalString, minQuantity: DecimalString): boolean {
  return compareDecimalStrings(currentQuantity, minQuantity, INVENTORY_SCALE) <= 0;
}

/** True when an OUT movement exceeds the currently available balance. */
export function isInsufficientStock(
  type: StockMovementType,
  quantity: DecimalString,
  available: DecimalString,
): boolean {
  return type === "OUT" && compareDecimalStrings(quantity, available, INVENTORY_SCALE) > 0;
}

export function formatInsufficientStockMessage(
  requested: DecimalString,
  available: DecimalString,
  unit: InventoryUnit,
): string {
  const unitLabel = unitLabels[unit];
  return `Yetersiz stok: talep edilen ${formatDecimal(requested)} ${unitLabel}, mevcut bakiye ${formatDecimal(available)} ${unitLabel}.`;
}

/**
 * Validates `minQuantity` (>= 0). Blank defaults to "0".
 * PIECE items require whole numbers.
 */
export function validateMinQuantity(
  raw: string,
  unit: InventoryUnit,
): { value: DecimalString; error?: undefined } | { value?: undefined; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: "0" };

  const parsed = parseDecimalInput(trimmed);
  if (parsed === null) {
    return {
      error:
        unit === "PIECE"
          ? "Geçerli bir tam sayı girin, örneğin 10."
          : "Geçerli bir miktar girin, örneğin 50 veya 12,5.",
    };
  }

  const [rawInt = "0", rawFrac = ""] = parsed.split(".");
  const normalizedInt = rawInt.replace(/^0+(?=\d)/, "") || "0";
  if (normalizedInt.length > INVENTORY_MAX_INTEGER_DIGITS) {
    return { error: `Tam kısım en fazla ${INVENTORY_MAX_INTEGER_DIGITS} basamak olabilir.` };
  }
  if (rawFrac.length > INVENTORY_SCALE) {
    return { error: `En fazla ${INVENTORY_SCALE} ondalık basamak girilebilir.` };
  }

  const normalized = normalizeDecimalString(parsed);
  if (unit === "PIECE" && !isWholeDecimal(normalized)) {
    return { error: "Adet birimindeki ürünler için minimum stok tam sayı olmalıdır." };
  }
  return { value: normalized };
}

/**
 * Validates stock movement `quantity` (> 0).
 * PIECE items require whole numbers.
 */
export function validateMovementQuantity(
  raw: string,
  unit: InventoryUnit,
): { value: DecimalString; error?: undefined } | { value?: undefined; error: string } {
  const parsed = parseDecimalInput(raw);
  if (parsed === null) {
    return {
      error:
        unit === "PIECE"
          ? "Geçerli bir tam sayı girin, örneğin 5."
          : "Geçerli bir miktar girin, örneğin 25 veya 12,5.",
    };
  }
  if (!/[1-9]/.test(parsed)) {
    return { error: "Miktar sıfırdan büyük olmalıdır." };
  }

  const [rawInt = "0", rawFrac = ""] = parsed.split(".");
  const normalizedInt = rawInt.replace(/^0+(?=\d)/, "") || "0";
  if (normalizedInt.length > INVENTORY_MAX_INTEGER_DIGITS) {
    return { error: `Tam kısım en fazla ${INVENTORY_MAX_INTEGER_DIGITS} basamak olabilir.` };
  }
  if (rawFrac.length > INVENTORY_SCALE) {
    return { error: `En fazla ${INVENTORY_SCALE} ondalık basamak girilebilir.` };
  }

  const normalized = normalizeDecimalString(parsed);
  if (unit === "PIECE" && !isWholeDecimal(normalized)) {
    return { error: "Adet birimindeki ürünler için miktar tam sayı olmalıdır." };
  }
  return { value: normalized };
}
