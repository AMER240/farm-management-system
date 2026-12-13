import type { DateOnly } from "@/types/common";

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: DateOnly, days: number): DateOnly {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Days in a range that includes both ends: the same day counts as 1. */
export function countDays(from: DateOnly, to: DateOnly): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
}
