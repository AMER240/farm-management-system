import type { DateOnly, DecimalString, Timestamp } from "@/types/common";

/** "2026-03-15" → "15.03.2026". Works on the text, so time zones cannot shift the day. */
export function formatDate(date: DateOnly): string {
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

const dateTimeFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});

/** ISO timestamp → Turkish local date and time. */
export function formatDateTime(timestamp: Timestamp): string {
  return dateTimeFormat.format(new Date(timestamp));
}

/** Today as YYYY-MM-DD in UTC, the day boundary the backend validates against. */
export function todayUtc(): DateOnly {
  return new Date().toISOString().slice(0, 10);
}

/** Adds integer days to a YYYY-MM-DD calendar date in UTC without timezone drift. */
export function addDaysUtc(date: DateOnly, days: number): DateOnly {
  const [year, month, day] = date.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

function toScaledBigInt(value: DecimalString, scale: number): bigint {
  const [integer = "0", fraction = ""] = value.split(".");
  const normalizedInt = integer.replace(/^0+(?=\d)/, "") || "0";
  const paddedFraction = fraction.padEnd(scale, "0").slice(0, scale);
  return BigInt(`${normalizedInt}${paddedFraction}`);
}

function fromScaledBigInt(total: bigint, scale: number): DecimalString {
  const factor = BigInt(10) ** BigInt(scale);
  const whole = total / factor;
  const fraction = (total % factor).toString().padStart(scale, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/** Sums two non-negative decimal strings using scaled BigInt arithmetic (never floating-point Number). */
export function addDecimalStrings(
  a: DecimalString,
  b: DecimalString,
  scale = 3,
): DecimalString {
  return fromScaledBigInt(toScaledBigInt(a, scale) + toScaledBigInt(b, scale), scale);
}

/** Subtracts b from a using scaled BigInt arithmetic. Returns null if a < b. */
export function subtractDecimalStrings(
  a: DecimalString,
  b: DecimalString,
  scale = 3,
): DecimalString | null {
  const left = toScaledBigInt(a, scale);
  const right = toScaledBigInt(b, scale);
  if (left < right) return null;
  return fromScaledBigInt(left - right, scale);
}

/** Compares two non-negative decimal strings without Number (-1 if a < b, 0 if equal, 1 if a > b). */
export function compareDecimalStrings(
  a: DecimalString,
  b: DecimalString,
  scale = 3,
): -1 | 0 | 1 {
  const left = toScaledBigInt(a, scale);
  const right = toScaledBigInt(b, scale);
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** Removes redundant leading/trailing zeroes from a validated decimal string without Number. */
export function normalizeDecimalString(value: DecimalString): DecimalString {
  const [rawInt = "0", rawFrac = ""] = value.split(".");
  const integer = rawInt.replace(/^0+(?=\d)/, "") || "0";
  const fraction = rawFrac.replace(/0+$/, "");
  return fraction ? `${integer}.${fraction}` : integer;
}

/** "1250.5" → "1.250,5", without going through a floating point number. */
export function formatDecimal(value: DecimalString): string {
  const [integer, fraction] = value.split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+$)/g, ".");
  return fraction ? `${grouped},${fraction}` : grouped;
}

/**
 * Converts what a user typed into the API's decimal format, or null if it is
 * not a non-negative number. Dots in groups of three are thousands separators,
 * as formatDecimal prints them: "1.250,5" → "1250.5", "1.250" → "1250".
 * Otherwise a single comma or dot is the decimal mark: "12,5" and "12.5" → "12.5".
 */
export function parseDecimalInput(input: string): DecimalString | null {
  const text = input.trim();
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(text)) {
    return text.replaceAll(".", "").replace(",", ".");
  }
  return /^\d+([.,]\d+)?$/.test(text) ? text.replace(",", ".") : null;
}
