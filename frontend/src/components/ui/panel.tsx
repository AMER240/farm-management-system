import type { ReactNode } from "react";

interface PanelProps {
  title: string;
  /** Short context next to the title, such as a date range or unit. */
  note?: ReactNode;
  children: ReactNode;
}

/** White box with a heading, for one topic on a page. */
export function Panel({ title, note, children }: PanelProps) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold">{title}</h3>
        {note && <p className="text-sm text-ink-muted tabular-nums">{note}</p>}
      </div>
      {children}
    </section>
  );
}
