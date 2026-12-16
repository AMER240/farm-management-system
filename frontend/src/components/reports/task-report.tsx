"use client";

import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate } from "@/lib/format";
import { roleLabels } from "@/lib/labels";
import type { TaskCounts, TaskReport } from "@/types/reports";

type Employee = TaskReport["employees"][number];

/** Whole percent of assigned tasks that are done, or null with nothing assigned. */
export function completionRate({ totalAssigned, completed }: TaskCounts): number | null {
  return totalAssigned === 0 ? null : Math.round((completed / totalAssigned) * 100);
}

const formatRate = (counts: TaskCounts) => {
  const rate = completionRate(counts);
  return rate === null ? "—" : `%${rate}`;
};

const columns: Column<Employee>[] = [
  {
    header: "Çalışan",
    cell: (employee) => (
      <div className="flex flex-col items-start gap-1">
        <span className="font-medium">{employee.name}</span>
        <span className="text-sm text-ink-muted wrap-anywhere">{employee.email}</span>
        {!employee.active && <Badge>Pasif kullanıcı</Badge>}
      </div>
    ),
  },
  { header: "Rol", cell: (employee) => roleLabels[employee.role] },
  { header: "Atanan", align: "right", cell: (employee) => employee.totalAssigned },
  { header: "Tamamlanan", align: "right", cell: (employee) => employee.completed },
  { header: "Açık", align: "right", cell: (employee) => employee.open },
  {
    header: "Geciken",
    align: "right",
    cell: (employee) =>
      employee.overdue > 0 ? <Badge tone="danger">{employee.overdue}</Badge> : 0,
  },
  { header: "Tamamlanma", align: "right", cell: formatRate },
];

/**
 * Task completion and overdue tasks by employee (GET /reports/tasks, FR-10).
 * A current-state report: the period chosen above does not apply to it.
 */
export function TaskReportSection() {
  const { data, error, isLoading, refetch } = useApiQuery<TaskReport>("/reports/tasks");
  const totals = data?.totals;

  return (
    <section aria-busy={isLoading} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Çalışan görevleri</h2>
        <p className="text-sm text-ink-muted">
          {data
            ? `${formatDate(data.asOf)} itibarıyla. Seçilen dönemden bağımsızdır; bitiş tarihi bugünden önce olan açık görevler geciken sayılır.`
            : "Seçilen dönemden bağımsız, bugünkü durum."}
        </p>
      </div>
      {totals && totals.totalAssigned > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["Atanan görev", totals.totalAssigned],
              ["Tamamlanan", totals.completed],
              ["Açık", totals.open],
              ["Geciken", totals.overdue],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-lg border border-line bg-surface p-4">
              <dt className="text-sm text-ink-muted">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <DataTable
        caption="Çalışanlara göre görev durumu"
        columns={columns}
        rows={data?.employees}
        getRowKey={(employee) => employee.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={<EmptyState title="Gösterilecek çalışan yok" />}
      />
    </section>
  );
}
