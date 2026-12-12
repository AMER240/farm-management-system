"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Panel } from "@/components/ui/panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate, formatDecimal } from "@/lib/format";
import {
  animalStatusLabels,
  animalTypeLabels,
  labelOrValue,
  plantingStatusLabels,
  reportProductLabels,
  taskStatusLabels,
  unitLabels,
} from "@/lib/labels";
import type { SummaryReport } from "@/types/reports";
import type { TaskStatus } from "@/types/tasks";

type LowStockItem = SummaryReport["inventory"]["lowStockItems"][number];

const lowStockColumns: Column<LowStockItem>[] = [
  { header: "Ürün", cell: (item) => <span className="font-medium">{item.name}</span> },
  {
    header: "Mevcut",
    align: "right",
    cell: (item) => `${formatDecimal(item.currentQuantity)} ${unitLabels[item.unit]}`,
  },
  {
    header: "En az",
    align: "right",
    cell: (item) => `${formatDecimal(item.minQuantity)} ${unitLabels[item.unit]}`,
  },
];

const taskStatuses = Object.keys(taskStatusLabels) as TaskStatus[];
const inlineLink = "font-semibold text-brand hover:underline";

export function DashboardView() {
  // Without from and to, the backend reports on the last 30 days.
  const { data, error, refetch } = useApiQuery<SummaryReport>("/reports/summary");
  return (
    <>
      <PageHeader title="Gösterge paneli" />
      {error ? (
        <div className="rounded-lg border border-line bg-surface">
          <ErrorState error={error} onRetry={refetch} />
        </div>
      ) : data ? (
        <>
          <CurrentState data={data} />
          <PeriodTotals data={data} />
          <LowStock {...data.inventory} />
        </>
      ) : (
        <div role="status" aria-label="Yükleniyor" className="flex flex-col gap-4">
          <Skeleton className="h-28 rounded-lg" />
          <Skeleton className="h-64 rounded-lg" />
        </div>
      )}
    </>
  );
}

function CurrentState({ data }: { data: SummaryReport }) {
  const { animals, fields, plantings, inventory, tasks } = data;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Şu anki durum</h2>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard href="/animals" label="Hayvan" value={animals.total} />
        <StatCard
          href="/fields"
          label="Ekili tarla"
          value={fields.active}
          note={`Toplam ${fields.total} tarla`}
        />
        <StatCard
          href="/inventory"
          label="Stoğu azalan ürün"
          value={inventory.lowStockCount}
          note={inventory.lowStockCount > 0 && <Badge tone="warning">Stok düşük</Badge>}
        />
        <StatCard
          href="/tasks"
          label="Geciken görev"
          value={tasks.overdue}
          note={tasks.overdue > 0 && <Badge tone="danger">Gecikmiş</Badge>}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Panel title="Hayvan türleri">
          <CountList
            rows={animals.byType.map(({ type, count }) => ({
              label: labelOrValue(animalTypeLabels, type),
              count,
            }))}
          />
        </Panel>
        <Panel title="Hayvan durumları">
          <CountList
            rows={animals.byStatus.map(({ status, count }) => ({
              label: labelOrValue(animalStatusLabels, status),
              count,
            }))}
          />
        </Panel>
        <Panel title="Ekimler" note={`${plantings.active} aktif`}>
          <CountList
            rows={plantings.byStatus.map(({ status, count }) => ({
              label: plantingStatusLabels[status].label,
              count,
            }))}
          />
        </Panel>
        <Panel title="Görevler" note={`Toplam ${tasks.total}`}>
          <CountList
            rows={taskStatuses.map((status) => ({
              label: taskStatusLabels[status].label,
              count: tasks.byStatus[status],
            }))}
          />
        </Panel>
      </div>
    </section>
  );
}

function PeriodTotals({ data: { range, harvest, production } }: { data: SummaryReport }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">Son {range.days} günün toplamı</h2>
        <p className="flex flex-wrap gap-x-4 text-sm">
          <span className="text-ink-muted tabular-nums">
            {formatDate(range.from)} – {formatDate(range.to)}
          </span>
          <Link href="/reports" className={inlineLink}>
            Günlük raporları aç
          </Link>
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Hasat"
          value={formatDecimal(harvest.totalKg)}
          unit={unitLabels.KG}
          note={`${harvest.count} hasat kaydı`}
        />
        {production.totals.map(({ product, unit, quantity }) => (
          <StatCard
            key={`${product}-${unit}`}
            label={`${labelOrValue(reportProductLabels, product)} üretimi`}
            value={formatDecimal(quantity)}
            unit={labelOrValue(unitLabels, unit)}
          />
        ))}
      </div>
      {production.totals.length === 0 && (
        <p className="text-sm text-ink-muted">Bu dönemde hayvansal üretim kaydı yok.</p>
      )}
    </section>
  );
}

function LowStock({ lowStockCount, lowStockItems }: SummaryReport["inventory"]) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Stoğu azalan ürünler</h2>
      <DataTable
        caption="Stoğu azalan ürünler"
        columns={lowStockColumns}
        rows={lowStockItems}
        getRowKey={(item) => item.id}
        empty={<EmptyState title="Stoğu azalan ürün yok" />}
      />
      {lowStockCount > lowStockItems.length && (
        <p className="text-sm text-ink-muted">
          {lowStockCount} üründen ilk {lowStockItems.length} tanesi gösteriliyor.{" "}
          <Link href="/inventory" className={inlineLink}>
            Envanteri aç
          </Link>
        </p>
      )}
    </section>
  );
}

interface StatCardProps {
  label: string;
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
  /** Page with the records behind the number. */
  href?: string;
}

function StatCard({ label, value, unit, note, href }: StatCardProps) {
  const classes =
    "flex min-w-0 flex-col items-start gap-1 rounded-lg border border-line bg-surface p-4";
  const content = (
    <>
      <span className="text-sm text-ink-muted">{label}</span>{" "}
      <span className="text-2xl font-semibold wrap-anywhere">
        {value}
        {unit && <span className="text-base font-normal text-ink-muted"> {unit}</span>}
      </span>{" "}
      {note && <span className="text-sm text-ink-muted">{note}</span>}
    </>
  );
  return href ? (
    <Link href={href} className={`${classes} hover:border-line-strong`}>
      {content}
    </Link>
  ) : (
    <div className={classes}>{content}</div>
  );
}

function CountList({ rows }: { rows: { label: string; count: number }[] }) {
  if (rows.length === 0) return <p className="text-sm text-ink-muted">Kayıt yok.</p>;
  return (
    <dl className="flex flex-col gap-2 text-sm">
      {rows.map(({ label, count }) => (
        <div key={label} className="flex justify-between gap-4">
          <dt>{label}</dt>
          <dd className="font-semibold tabular-nums">{count}</dd>
        </div>
      ))}
    </dl>
  );
}
