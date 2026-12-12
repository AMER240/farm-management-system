import { normalizeDecimalString, parseDecimalInput, todayUtc } from "@/lib/format";
import type { DateOnly, DecimalString } from "@/types/common";
import type { PlantingStatus } from "@/types/crops";

export const FIELD_AREA_MAX_SCALE = 2;
export const FIELD_AREA_MAX_INTEGER_DIGITS = 8;
export const HARVEST_QTY_MAX_SCALE = 3;
export const HARVEST_QTY_MAX_INTEGER_DIGITS = 9;
export const MAX_GROWTH_DAYS = 3650;

export function isActivePlantingStatus(status: PlantingStatus): boolean {
  return status === "PLANTED" || status === "GROWING";
}

/**
 * Allowed manual statuses when editing an existing planting.
 * HARVESTED is set automatically by recording a harvest; closed statuses are terminal.
 */
export function allowedPlantingStatusOptions(current: PlantingStatus): PlantingStatus[] {
  switch (current) {
    case "PLANTED":
      return ["PLANTED", "GROWING", "CANCELLED"];
    case "GROWING":
      return ["GROWING", "CANCELLED"];
    case "HARVESTED":
      return ["HARVESTED"];
    case "CANCELLED":
      return ["CANCELLED"];
  }
}

export interface DecimalValidationOptions {
  maxScale: number;
  maxIntegerDigits: number;
  example: string;
}

/**
 * Parses and validates a strictly positive decimal quantity without converting to Number.
 */
export function validatePositiveDecimal(
  raw: string,
  { maxScale, maxIntegerDigits, example }: DecimalValidationOptions,
): { value: DecimalString; error?: undefined } | { value?: undefined; error: string } {
  const parsed = parseDecimalInput(raw);
  if (parsed === null) {
    return { error: `Geçerli bir sayı girin, örneğin ${example}.` };
  }
  if (!/[1-9]/.test(parsed)) {
    return { error: "Değer sıfırdan büyük olmalıdır." };
  }
  const [rawInt = "0", rawFrac = ""] = parsed.split(".");
  const normalizedInt = rawInt.replace(/^0+(?=\d)/, "") || "0";
  if (normalizedInt.length > maxIntegerDigits) {
    return { error: `Tam kısım en fazla ${maxIntegerDigits} basamak olabilir.` };
  }
  if (rawFrac.length > maxScale) {
    return { error: `En fazla ${maxScale} ondalık basamak girilebilir.` };
  }
  return { value: normalizeDecimalString(parsed) };
}

/**
 * Validates positive integer growth days (1..3650).
 */
export function validateGrowthDays(
  raw: string,
): { value: number; error?: undefined } | { value?: undefined; error: string } {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { error: "Yetişme süresi pozitif bir tam sayı olmalıdır." };
  }
  const value = Number.parseInt(trimmed, 10);
  if (value < 1) {
    return { error: "Yetişme süresi en az 1 gün olmalıdır." };
  }
  if (value > MAX_GROWTH_DAYS) {
    return { error: `Yetişme süresi en fazla ${MAX_GROWTH_DAYS} gün olabilir.` };
  }
  return { value };
}

export function validateExpectedHarvestDate(
  plantingDate: DateOnly,
  expectedHarvestDate: DateOnly,
): string | undefined {
  if (!expectedHarvestDate) return undefined;
  if (plantingDate && expectedHarvestDate < plantingDate) {
    return "Beklenen hasat tarihi ekim tarihinden önce olamaz.";
  }
  return undefined;
}

export function validateHarvestDate(
  harvestDate: DateOnly,
  plantingDate: DateOnly,
  today: DateOnly = todayUtc(),
): string | undefined {
  if (!harvestDate) return "Hasat tarihi zorunludur.";
  if (harvestDate < plantingDate) {
    return "Hasat tarihi ekim tarihinden önce olamaz.";
  }
  if (harvestDate > today) {
    return "Hasat tarihi bugünden sonra olamaz.";
  }
  return undefined;
}
