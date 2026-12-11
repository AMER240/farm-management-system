import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { EmptyState, ErrorState, Skeleton } from "./states";

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  /** Use "right" for quantities so digits line up. */
  align?: "left" | "right";
}

interface DataTableProps<T> {
  /** Names the table for screen readers. */
  caption: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  getRowKey: (row: T) => string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** Shown when there are no rows; pass an <EmptyState>. */
  empty?: ReactNode;
}

const SKELETON_ROWS = 5;

/** Table with built-in loading, empty and error states. Scrolls sideways on narrow screens. */
export function DataTable<T>({
  caption,
  columns,
  rows = [],
  getRowKey,
  isLoading = false,
  error,
  onRetry,
  empty = <EmptyState title="Kayıt bulunamadı" />,
}: DataTableProps<T>) {
  const frame = "overflow-hidden rounded-lg border border-line bg-surface";
  if (error) {
    return (
      <div className={frame}>
        <ErrorState error={error} onRetry={onRetry} />
      </div>
    );
  }
  if (!isLoading && rows.length === 0) return <div className={frame}>{empty}</div>;

  const alignment = (column: Column<T>) =>
    column.align === "right" ? "text-right tabular-nums" : "text-left";

  return (
    <div className={frame}>
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className="overflow-x-auto focus-visible:outline-offset-[-2px]"
      >
        <table aria-busy={isLoading} className="w-full border-collapse text-sm">
          <caption className="sr-only">{isLoading ? `${caption}, yükleniyor` : caption}</caption>
          <thead className="border-b border-line bg-canvas/60">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.header}
                  scope="col"
                  className={cx(
                    "px-4 py-3 font-semibold whitespace-nowrap text-ink-muted",
                    alignment(column),
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody
            className={cx("divide-y divide-line", isLoading && rows.length > 0 && "opacity-50")}
          >
            {rows.length === 0
              ? Array.from({ length: SKELETON_ROWS }, (_, index) => (
                  <tr key={index}>
                    {columns.map((column) => (
                      <td key={column.header} className="px-4 py-3.5">
                        <Skeleton className="h-4 w-full min-w-16" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr key={getRowKey(row)} className="hover:bg-canvas/60">
                    {columns.map((column) => (
                      <td key={column.header} className={cx("px-4 py-3", alignment(column))}>
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
