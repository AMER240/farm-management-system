"use client";

import { ArrowLeft, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate, formatDateTime, formatDecimal } from "@/lib/format";
import { plantingStatusLabels } from "@/lib/labels";
import { useCanManage } from "@/lib/use-can-manage";
import type { Paginated } from "@/types/common";
import type { Field, Harvest, Planting } from "@/types/crops";
import type { Role } from "@/types/users";
import { HarvestForm } from "./harvest-form";
import { PlantingEditForm } from "./planting-form";

const HARVESTS_PAGE_SIZE = 10;

interface PlantingDetailViewProps {
  id: string;
  role?: Role;
}

const harvestColumns: Column<Harvest>[] = [
  {
    header: "Hasat tarihi",
    cell: (harvest) => formatDate(harvest.harvestDate),
  },
  {
    header: "Miktar (kg)",
    align: "right",
    cell: (harvest) => (
      <span className="font-semibold">{formatDecimal(harvest.quantity)} kg</span>
    ),
  },
  {
    header: "Not",
    cell: (harvest) => harvest.notes ?? "—",
  },
  {
    header: "Kayıt zamanı",
    cell: (harvest) => formatDateTime(harvest.createdAt),
  },
];

export function PlantingDetailView({ id, role }: PlantingDetailViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);
  const [harvestsPage, setHarvestsPage] = useState(1);
  const [modalMode, setModalMode] = useState<"edit" | "harvest" | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const plantingQuery = useApiQuery<Planting>(`/plantings/${id}`);
  const fieldQuery = useApiQuery<Field>(
    plantingQuery.data ? `/fields/${plantingQuery.data.field.id}` : null,
  );
  const harvestsQuery = useApiQuery<Paginated<Harvest>>(
    plantingQuery.data ? `/plantings/${id}/harvests` : null,
    { page: harvestsPage, limit: HARVESTS_PAGE_SIZE },
  );

  const backLink = (
    <Link
      href="/plantings"
      className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-brand hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Ekimlere dön
    </Link>
  );

  if (plantingQuery.error) {
    return (
      <>
        {backLink}
        <div className="rounded-lg border border-line bg-surface">
          <ErrorState error={plantingQuery.error} onRetry={plantingQuery.refetch} />
        </div>
      </>
    );
  }

  if (plantingQuery.isLoading || !plantingQuery.data) {
    return (
      <>
        {backLink}
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
          <Skeleton className="h-7 w-64" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        </div>
      </>
    );
  }

  const planting = plantingQuery.data;
  const isFieldArchived = Boolean(fieldQuery.data?.isArchived);
  const canRecordHarvest = planting.status !== "CANCELLED" && fieldQuery.data?.isArchived === false;
  const closeModal = () => {
    if (!isSaving) setModalMode(null);
  };

  return (
    <>
      {backLink}
      <PageHeader
        title={`${planting.field.name} – ${planting.cropType.name}`}
        description={`Ekim tarihi: ${formatDate(planting.plantingDate)}`}
        actions={
          canManage && (
            <>
              <Button variant="secondary" onClick={() => setModalMode("edit")}>
                <Pencil aria-hidden className="size-4" />
                Ekimi düzenle
              </Button>
              {canRecordHarvest && (
                <Button onClick={() => setModalMode("harvest")}>
                  <Plus aria-hidden className="size-4" />
                  Hasat ekle
                </Button>
              )}
            </>
          )
        }
      />

      {planting.status === "CANCELLED" && (
        <p className="rounded-lg border border-line bg-canvas px-4 py-3 text-sm text-ink-muted">
          Bu ekim iptal edilmiştir. Geçmiş kayıtlar korunur; yeni hasat kaydı eklenemez.
        </p>
      )}
      {canManage && fieldQuery.error && (
        <ErrorState error={fieldQuery.error} onRetry={fieldQuery.refetch} />
      )}
      {isFieldArchived && (
        <p className="rounded-lg border border-line bg-warning-soft/50 px-4 py-3 text-sm text-ink">
          Bu ekimin ait olduğu tarla arşivlenmiştir. Geçmiş hasat kayıtları korunur; yeni hasat
          kaydı eklenemez.
        </p>
      )}

      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-4 text-base font-semibold">Ekim bilgileri</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Tarla</dt>
            <dd className="text-sm font-semibold">
              <Link href={`/fields/${planting.field.id}`} className="text-brand hover:underline">
                {planting.field.name}
              </Link>
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Ürün türü</dt>
            <dd className="text-sm font-semibold">{planting.cropType.name}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Durum</dt>
            <dd>
              <StatusBadge {...plantingStatusLabels[planting.status]} />
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Ekim tarihi</dt>
            <dd className="text-sm tabular-nums">{formatDate(planting.plantingDate)}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Beklenen hasat</dt>
            <dd className="text-sm tabular-nums">{formatDate(planting.expectedHarvestDate)}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Hasat sayısı</dt>
            <dd className="text-sm font-semibold tabular-nums">{planting.harvestCount}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Toplam hasat</dt>
            <dd className="text-sm font-semibold tabular-nums">
              {formatDecimal(planting.totalHarvestKg)} kg
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Son güncelleme</dt>
            <dd className="text-sm tabular-nums">{formatDateTime(planting.updatedAt)}</dd>
          </div>
        </dl>

        <div className="mt-4 border-t border-line pt-4">
          <h3 className="text-xs font-medium text-ink-muted">Notlar</h3>
          <p className="mt-1 text-sm whitespace-pre-wrap">
            {planting.notes ?? "Not eklenmemiş."}
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Hasat geçmişi</h2>
            <p className="text-sm text-ink-muted">
              Tüm hasat kayıtları silinmeden saklanır.
            </p>
          </div>
          {canManage && canRecordHarvest && (
            <Button size="sm" onClick={() => setModalMode("harvest")}>
              <Plus aria-hidden className="size-4" />
              Hasat ekle
            </Button>
          )}
        </div>

        <DataTable
          caption="Hasat geçmişi"
          columns={harvestColumns}
          rows={harvestsQuery.data?.items}
          getRowKey={(harvest) => harvest.id}
          isLoading={harvestsQuery.isLoading}
          error={harvestsQuery.error}
          onRetry={harvestsQuery.refetch}
          empty={
            <EmptyState
              title="Henüz hasat kaydı yok"
              description={
                planting.status === "CANCELLED"
                  ? "İptal edilen ekim için hasat kaydı bulunmamaktadır."
                  : isFieldArchived
                    ? "Arşivlenmiş tarla için yeni hasat kaydı eklenemez."
                    : "İlk hasat kaydını eklediğinizde ekim durumu otomatik olarak Hasat edildi olur."
              }
              action={
                canManage && canRecordHarvest ? (
                  <Button size="sm" onClick={() => setModalMode("harvest")}>
                    Hasat ekle
                  </Button>
                ) : undefined
              }
            />
          }
        />

        {harvestsQuery.data && (
          <Pagination {...harvestsQuery.data} onPageChange={setHarvestsPage} />
        )}
      </section>

      <Modal
        open={modalMode === "edit"}
        onClose={closeModal}
        isBusy={isSaving}
        title="Ekimi düzenle"
      >
        <PlantingEditForm
          planting={planting}
          onPendingChange={setIsSaving}
          onCancel={closeModal}
          onSaved={() => {
            setIsSaving(false);
            setModalMode(null);
            toast.success("Ekim kaydı güncellendi.");
            plantingQuery.refetch();
          }}
        />
      </Modal>

      <Modal
        open={modalMode === "harvest" && canRecordHarvest}
        onClose={closeModal}
        isBusy={isSaving}
        title="Hasat ekle"
        description={`${planting.field.name} – ${planting.cropType.name}`}
      >
        <HarvestForm
          planting={planting}
          onPendingChange={setIsSaving}
          onCancel={closeModal}
          onSaved={(saved) => {
            setIsSaving(false);
            setModalMode(null);
            setHarvestsPage(1);
            toast.success(`${formatDecimal(saved.quantity)} kg hasat kaydı eklendi.`);
            plantingQuery.refetch();
            harvestsQuery.refetch();
          }}
        />
      </Modal>
    </>
  );
}
