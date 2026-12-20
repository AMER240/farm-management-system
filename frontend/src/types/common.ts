/** Decimal quantities travel as strings ("1250.5"). Never convert them to number for arithmetic. */
export type DecimalString = string;

/** Calendar day as YYYY-MM-DD (UTC). */
export type DateOnly = string;

/** ISO 8601 timestamp. */
export type Timestamp = string;

/** Shared archive list filter matching BE-10 (`?archived=false|true|all`). */
export type ArchivedFilter = "false" | "true" | "all";

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** Short user reference embedded in tasks, comments and stock movements. */
export interface UserRef {
  id: string;
  fullName: string;
}
