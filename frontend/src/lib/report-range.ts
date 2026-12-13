import type { DateOnly } from "@/types/common";
import { addDays, countDays } from "./dates";

/** Limit of the reports endpoints. */
export const MAX_RANGE_DAYS = 366;

export interface DateRange {
  from: DateOnly;
  to: DateOnly;
}

/** The last `days` days up to and including `today`. */
export function lastDays(days: number, today: DateOnly): DateRange {
  return { from: addDays(today, -(days - 1)), to: today };
}

/** Why the backend would refuse the range, or undefined if it is valid. */
export function getRangeError({ from, to }: DateRange): string | undefined {
  if (!from || !to) return "Başlangıç ve bitiş tarihini seçin.";
  if (from > to) return "Başlangıç tarihi bitiş tarihinden sonra olamaz.";
  if (countDays(from, to) > MAX_RANGE_DAYS) {
    return `En fazla ${MAX_RANGE_DAYS} günlük bir dönem seçebilirsiniz.`;
  }
}
