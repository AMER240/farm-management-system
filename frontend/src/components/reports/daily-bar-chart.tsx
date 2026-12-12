"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { DataTable, type Column } from "@/components/ui/data-table";
import { getLabelIndexes, getTicks } from "@/lib/chart-scale";
import { cx } from "@/lib/cx";
import { formatDate, formatDecimal } from "@/lib/format";
import type { SeriesPoint } from "@/types/reports";

const fullFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
/** 12500 → "12,5 B", for axes where full numbers would not fit. */
const compactFormat = new Intl.NumberFormat("tr-TR", {
  notation: "compact",
  maximumFractionDigits: 2,
});

/** Narrower than this, the chart scrolls sideways instead of shrinking further. */
const MIN_DAY_WIDTH_PX = 2;
/** Up to this many days there is room for a gap between bars and rounded tops. */
const MAX_SPACED_DAYS = 92;

interface DailyBarChartProps {
  /** Names what is measured, e.g. "Günlük miktar: Süt". */
  label: string;
  unit: string;
  points: SeriesPoint[];
}

/**
 * One bar per day, for a single product in a single unit. Pointer and arrow
 * keys show the exact value; the same numbers are in the table below.
 */
export function DailyBarChart({ label, unit, points }: DailyBarChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // A chart too wide for the screen opens at the most recent days.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollLeft = box.scrollWidth;
  }, [points]);

  // Numbers only decide bar heights. Every value shown is the API's own string.
  const values = points.map((point) => Number(point.quantity));
  const ticks = getTicks(Math.max(0, ...values));
  const top = ticks[ticks.length - 1] || 1;
  const axisFormat = top >= 10_000 ? compactFormat : fullFormat;
  const isSpaced = points.length <= MAX_SPACED_DAYS;
  const toHeight = (value: number) => `${(value / top) * 100}%`;
  // Shifting by its own position aligns a label left at the start of the chart,
  // centred in the middle and right at the end, so it never sticks out.
  const alignTo = (index: number) => {
    const position = `${((index + 0.5) / points.length) * 100}%`;
    return { left: position, transform: `translateX(-${position})` };
  };
  const active = activeIndex === null ? undefined : points[activeIndex];

  function handlePointer(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * points.length);
    setActiveIndex(Math.min(Math.max(index, 0), points.length - 1));
  }

  function handleKey(event: KeyboardEvent) {
    const last = points.length - 1;
    const current = activeIndex ?? last;
    const targets: Record<string, number> = {
      ArrowLeft: Math.max(current - 1, 0),
      ArrowRight: Math.min(current + 1, last),
      Home: 0,
      End: last,
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    setActiveIndex(targets[event.key]);
  }

  const columns: Column<SeriesPoint>[] = [
    { header: "Tarih", cell: (point) => formatDate(point.date) },
    { header: `Miktar (${unit})`, align: "right", cell: (point) => formatDecimal(point.quantity) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <div aria-hidden className="relative mt-12 h-44 w-10 shrink-0 text-xs text-ink-muted">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 tabular-nums"
              style={{ bottom: toHeight(tick) }}
            >
              {axisFormat.format(tick)}
            </span>
          ))}
        </div>
        {/* The top padding leaves room for the tooltip inside the scrolling box. */}
        <div ref={scrollRef} className="min-w-0 flex-1 overflow-x-auto pt-12">
          <div style={{ minWidth: points.length * MIN_DAY_WIDTH_PX }}>
            <div
              role="group"
              tabIndex={0}
              aria-label={`${label}, grafik. Günler arasında ok tuşlarıyla gezinin.`}
              onPointerMove={handlePointer}
              onPointerDown={handlePointer}
              onPointerLeave={() => setActiveIndex(null)}
              onKeyDown={handleKey}
              onFocus={() => setActiveIndex((index) => index ?? points.length - 1)}
              onBlur={() => setActiveIndex(null)}
              className="relative h-44 focus-visible:outline-offset-[-2px]"
            >
              {ticks.map((tick) => (
                <div
                  key={tick}
                  className={cx(
                    "absolute inset-x-0 h-px",
                    tick === 0 ? "bg-line-strong" : "bg-line",
                  )}
                  style={{ bottom: toHeight(tick) }}
                />
              ))}
              <div className="absolute inset-0 flex items-end">
                {values.map((value, index) => (
                  <div
                    key={points[index].date}
                    className={cx(
                      "flex h-full flex-1 items-end justify-center",
                      isSpaced && "px-px",
                    )}
                  >
                    <div
                      className={cx(
                        "w-full max-w-6",
                        isSpaced && "rounded-t",
                        index === activeIndex ? "bg-chart-active" : "bg-chart",
                      )}
                      style={{ height: toHeight(value) }}
                    />
                  </div>
                ))}
              </div>
              {active && activeIndex !== null && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute bottom-full mb-1 rounded-md bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white tabular-nums"
                  style={alignTo(activeIndex)}
                >
                  <p className="font-semibold">
                    {formatDecimal(active.quantity)} {unit}
                  </p>
                  <p>{formatDate(active.date)}</p>
                </div>
              )}
            </div>
            <div aria-hidden className="relative mt-2 h-4 text-xs text-ink-muted tabular-nums">
              {getLabelIndexes(points.length, 4).map((index) => (
                <span key={index} className="absolute whitespace-nowrap" style={alignTo(index)}>
                  {formatDate(points[index].date).slice(0, 5)}
                </span>
              ))}
            </div>
          </div>
        </div>
        <p aria-live="polite" className="sr-only">
          {active && `${formatDate(active.date)}: ${formatDecimal(active.quantity)} ${unit}`}
        </p>
      </div>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer font-medium text-brand">
          Tablo olarak göster
        </summary>
        <div className="mt-3 max-h-80 overflow-y-auto">
          <DataTable caption={label} columns={columns} rows={points} getRowKey={(p) => p.date} />
        </div>
      </details>
    </div>
  );
}
