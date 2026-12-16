"use client";

import { useState, type ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Panel } from "@/components/ui/panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import type { ApiError } from "@/lib/api/errors";
import { useApiQuery } from "@/lib/api/use-api-query";
import { cx } from "@/lib/cx";
import { formatDate, formatDecimal, todayUtc } from "@/lib/format";
import { labelOrValue, reportProductLabels, unitLabels } from "@/lib/labels";
import { lastDays } from "@/lib/report-range";
import type { HarvestReport, ProductionReport, ReportRange, SeriesPoint } from "@/types/reports";
import { DailyBarChart } from "./daily-bar-chart";
import { RangeFilter } from "./range-filter";
import { TaskReportSection } from "./task-report";

export function ReportsView() {
  const [selected, setSelected] = useState(() => lastDays(30, todayUtc()));
  const harvest = useApiQuery<HarvestReport>("/reports/harvest", { ...selected });
  const production = useApiQuery<ProductionReport>("/reports/production", { ...selected });

  return (
    <>
      <PageHeader
        title="Raporlar"
        description="Seçtiğiniz dönemin günlük hasat ve üretim miktarları, çalışanların görev durumu."
      />
      <RangeFilter value={selected} onChange={setSelected} />

      <ReportSection title="Bitkisel üretim" query={harvest}>
        {({ points, total, range }) => (
          <SeriesPanel name="Hasat" unit={unitLabels.KG} {...{ points, total, range }} />
        )}
      </ReportSection>

      <ReportSection title="Hayvansal üretim" query={production}>
        {({ series, range }) =>
          series.length === 0 ? (
            <div className="rounded-lg border border-line bg-surface">
              <EmptyState title="Bu dönemde üretim kaydı yok" />
            </div>
          ) : (
            // One chart per product and unit: litres and pieces never share an axis.
            <div className="grid gap-4 xl:grid-cols-2">
              {series.map(({ product, unit, total, points }) => (
                <SeriesPanel
                  key={`${product}-${unit}`}
                  name={labelOrValue(reportProductLabels, product)}
                  unit={labelOrValue(unitLabels, unit)}
                  {...{ points, total, range }}
                />
              ))}
            </div>
          )
        }
      </ReportSection>

      <TaskReportSection />
    </>
  );
}

interface ReportSectionProps<T> {
  title: string;
  query: { data?: T; error?: ApiError; isLoading: boolean; refetch: () => void };
  children: (data: T) => ReactNode;
}

/** Heading plus loading and error handling. Keeps the old charts, dimmed, while a new range loads. */
function ReportSection<T>({ title, query, children }: ReportSectionProps<T>) {
  const { data, error, isLoading, refetch } = query;
  return (
    <section aria-busy={isLoading} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {error ? (
        <div className="rounded-lg border border-line bg-surface">
          <ErrorState error={error} onRetry={refetch} />
        </div>
      ) : data ? (
        <div className={cx(isLoading && "opacity-50")}>{children(data)}</div>
      ) : (
        <Skeleton className="h-80 rounded-lg" />
      )}
    </section>
  );
}

interface SeriesPanelProps {
  name: string;
  unit: string;
  total: string;
  points: SeriesPoint[];
  range: ReportRange;
}

function SeriesPanel({ name, unit, total, points, range }: SeriesPanelProps) {
  const isEmpty = points.every((point) => Number(point.quantity) === 0);
  return (
    <Panel title={name} note={`${formatDate(range.from)} – ${formatDate(range.to)}`}>
      <p>
        <span className="text-2xl font-semibold">{formatDecimal(total)}</span>{" "}
        <span className="text-ink-muted">{unit}, dönem toplamı</span>
      </p>
      {isEmpty ? (
        <p className="py-8 text-center text-sm text-ink-muted">Bu dönemde kayıt yok.</p>
      ) : (
        <DailyBarChart label={`Günlük miktar: ${name}`} unit={unit} points={points} />
      )}
    </Panel>
  );
}
