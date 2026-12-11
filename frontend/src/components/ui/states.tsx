import { CircleAlert, Sprout } from "lucide-react";
import type { ReactNode } from "react";
import { ApiError, getErrorMessage } from "@/lib/api/errors";
import { cx } from "@/lib/cx";
import { Button } from "./button";

/** Grey block in the shape of content that is still loading. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("animate-pulse rounded bg-line", className)} />;
}

interface EmptyStateProps {
  title: string;
  description?: string;
  /** Usually the button that creates the first record. */
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <Sprout aria-hidden className="size-8 text-brand" />
      <p className="font-semibold">{title}</p>
      {description && <p className="max-w-prose text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const details = error instanceof ApiError ? error.details : [];
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <CircleAlert aria-hidden className="size-8 text-danger" />
      <p className="font-semibold">{getErrorMessage(error)}</p>
      {details.length > 0 && (
        <p lang="en" className="max-w-prose text-sm text-ink-muted">
          {details.join("; ")}
        </p>
      )}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-2" onClick={onRetry}>
          Yeniden dene
        </Button>
      )}
    </div>
  );
}
