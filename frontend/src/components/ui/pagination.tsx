import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

interface PaginationProps {
  page: number;
  limit: number;
  total: number;
  onPageChange: (page: number) => void;
}

/** Takes `page`, `limit` and `total` straight from a list response. Hidden for empty lists. */
export function Pagination({ page, limit, total, onPageChange }: PaginationProps) {
  if (total === 0) return null;
  const pageCount = Math.ceil(total / limit);
  const first = (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);

  return (
    <nav
      aria-label="Sayfalama"
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <p aria-live="polite" className="text-ink-muted tabular-nums">
        {/* A page past the end has no range, e.g. after its last row was removed. */}
        {first <= last ? `${total} kayıttan ${first}–${last} arası` : `${total} kayıt`}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.min(page - 1, pageCount))}
        >
          <ChevronLeft aria-hidden className="size-4" />
          Önceki
        </Button>
        <span className="px-1 tabular-nums">
          {page} / {pageCount}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          Sonraki
          <ChevronRight aria-hidden className="size-4" />
        </Button>
      </div>
    </nav>
  );
}
