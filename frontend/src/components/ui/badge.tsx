import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import type { StatusLabel, Tone } from "@/lib/labels";

const tones: Record<Tone, string> = {
  neutral: "bg-canvas text-ink-muted ring-1 ring-line ring-inset",
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Badge for an entry of a status map: `<StatusBadge {...taskStatusLabels[task.status]} />`. */
export function StatusBadge({ label, tone }: StatusLabel) {
  return <Badge tone={tone}>{label}</Badge>;
}
