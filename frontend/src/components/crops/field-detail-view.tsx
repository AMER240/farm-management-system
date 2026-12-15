"use client";

import { Archive, ArchiveRestore, ArrowLeft, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate, formatDateTime, formatDecimal } from "@/lib/format";
import { plantingStatusLabels } from "@/lib/labels";
import { useCanManage } from "@/lib/use-can-manage";
import type { Paginated } from "@/types/common";
import type { Field, Planting } from "@/types/crops";
import type { Role } from "@/types/users";
import { FieldForm } from "./field-form";
import { PlantingCreateForm } from "./planting-form";

const PLANTINGS_PAGE_SIZE = 10;

interface FieldDetailViewProps {
  id: string;
  role?: Role;
}

const plantingColumns: Column<Planting>[] = [
  {
    header: "Ürün türü",
    cell: (planting) => (
      <Link
        href={`/plantings/${planting.id}`}
        className="font-semibold text-brand hover:underline"
      >
        {planting.cropType.name}
      </Link>
    ),
  },
  { header: "Ekim tarihi", cell: (planting) => formatDate(planting.plantingDate) },
  { header: "Beklenen hasat", cell: (planting) => formatDate(planting.expectedHarvestDate) },
  {
    header: "Durum",
    cell: (planting) => <StatusBadge {...plantingStatusLabels[planting.status]} />,
  },
  {
    header: "Hasat sayısı",
    align: "right",
    cell: (planting) => planting.harvestCount,
  },
  {
    header: "Toplam hasat (kg)",
    align: "right",
    cell: (planting) => formatDecimal(planting.totalHarvestKg),
  },
  {
    header: "İşlemler",
    align: "right",
    cell: (planting) => (
      <Link
        href={`/plantings/${planting.id}`}
        className="rounded-md px-2.5 py-1.5 text-sm font-medium text-brand hover:bg-brand-soft"
      >
        Ayrıntılar
      </Link>
    ),
  },
];

export function FieldDetailView({ id, role }: FieldDetailViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);
  const [plantingsPage, setPlantingsPage] = useState(1);
  const [modalMode, setModalMode] = useState<"edit" | "planting" | "archive" | "restore" | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);

  const fieldQuery = useApiQuery<Field>(`/fields/${id}`);
  const plantingsQuery = useApiQuery<Paginated<Planting>>(
    fieldQuery.data ? "/plantings" : null,
    { fieldId: id, page: plantingsPage, limit: PLANTINGS_PAGE_SIZE },
  );

  const backLink = (
    <Link
      href="/fields"
      className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-brand hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Tarlalara dön
    </Link>
  );

  if (fieldQuery.error) {
    return (
      <>
        {backLink}
        <div className="rounded-lg border border-line bg-surface">
          <ErrorState error={fieldQuery.error} onRetry={fieldQuery.refetch} />
        </div>
      </>
    );
  }

  if (fieldQuery.isLoading || !fieldQuery.data) {
    return (
      <>
        {backLink}
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
          <Skeleton className="h-7 w-56" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        </div>
      </>
    );
  }

  const field = fieldQuery.data;
  const closeModal = () => {
    if (!isSaving) setModalMode(null);
  };

  return (
    <>
      {backLink}
      <PageHeader
        title={field.name}
        description={field.location ?? "Konum belirtilmemiş"}
        actions={
          canManage && (
            <>
              <Button variant="secondary" onClick={() => setModalMode("edit")}>
                <Pencil aria-hidden className="size-4" />
                Tarlayı düzenle
              </Button>
              {field.isArchived ? (
                <Button variant="secondary" onClick={() => setModalMode("restore")}>
                  <ArchiveRestore aria-hidden className="size-4" />
                  Geri yükle
                </Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => setModalMode("archive")}>
                    <Archive aria-hidden className="size-4" />
                    Arşivle
                  </Button>
                  <Button onClick={() => setModalMode("planting")}>
                    <Plus aria-hidden className="size-4" />
                    Yeni ekim
                  </Button>
                </>
              )}
            </>
          )
        }
      />

      {field.isArchived && (
        <p className="rounded-lg border border-line bg-warning-soft/50 px-4 py-3 text-sm text-ink">
          Bu tarla arşivlenmiştir. Geçmiş ekim ve hasat kayıtları okunabilir ve tarla bilgileri
          düzeltilebilir; ancak yeni ekim veya hasat kaydı eklenemez.
        </p>
      )}

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">Tarla bilgileri</h2>
          {field.isArchived && <Badge>Arşivlendi</Badge>}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Alan</dt>
            <dd className="text-sm font-semibold tabular-nums">
              {formatDecimal(field.area)} hektar
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Konum</dt>
            <dd className="text-sm">{field.location ?? "Belirtilmemiş"}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Aktif durum</dt>
            <dd>
              {field.activePlanting ? (
                <StatusBadge {...plantingStatusLabels[field.activePlanting.status]} />
              ) : field.isArchived ? (
                <Badge>Arşivlendi</Badge>
              ) : (
                <Badge>Boş</Badge>
              )}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Son güncelleme</dt>
            <dd className="text-sm tabular-nums">{formatDateTime(field.updatedAt)}</dd>
          </div>
        </dl>

        {field.activePlanting && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-canvas/60 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold">
                Aktif ekim: {field.activePlanting.cropTypeName}
              </span>
              <span className="text-ink-muted">
                Ekim: {formatDate(field.activePlanting.plantingDate)}
              </span>
              <span className="text-ink-muted">
                Beklenen hasat: {formatDate(field.activePlanting.expectedHarvestDate)}
              </span>
            </div>
            <Link
              href={`/plantings/${field.activePlanting.id}`}
              className="font-semibold text-brand hover:underline"
            >
              Ekim ayrıntısına git
            </Link>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Ekim geçmişi</h2>
        <DataTable
          caption="Tarla ekim geçmişi"
          columns={plantingColumns}
          rows={plantingsQuery.data?.items}
          getRowKey={(planting) => planting.id}
          isLoading={plantingsQuery.isLoading}
          error={plantingsQuery.error}
          onRetry={plantingsQuery.refetch}
          empty={
            <EmptyState
              title="Bu tarlada henüz ekim kaydı yok"
              description={
                field.isArchived
                  ? "Arşivlenmiş tarlaya yeni ekim eklenemez."
                  : "Yeni bir ekim başlatarak ürün takibine başlayabilirsiniz."
              }
              action={
                canManage && !field.isArchived ? (
                  <Button size="sm" onClick={() => setModalMode("planting")}>
                    Yeni ekim
                  </Button>
                ) : undefined
              }
            />
          }
        />
        {plantingsQuery.data && (
          <Pagination {...plantingsQuery.data} onPageChange={setPlantingsPage} />
        )}
      </section>

      <Modal
        open={modalMode === "edit"}
        onClose={closeModal}
        isBusy={isSaving}
        title="Tarlayı düzenle"
      >
        <FieldForm
          field={field}
          onPendingChange={setIsSaving}
          onCancel={closeModal}
          onSaved={(saved) => {
            setIsSaving(false);
            setModalMode(null);
            toast.success(`${saved.name} tarlası güncellendi.`);
            fieldQuery.refetch();
            plantingsQuery.refetch();
          }}
        />
      </Modal>

      <Modal
        open={modalMode === "planting" && !field.isArchived}
        onClose={closeModal}
        isBusy={isSaving}
        title="Yeni ekim"
      >
        <PlantingCreateForm
          lockedField={{ id: field.id, name: field.name }}
          onPendingChange={setIsSaving}
          onCancel={closeModal}
          onSaved={() => {
            setIsSaving(false);
            setModalMode(null);
            toast.success("Ekim kaydı oluşturuldu.");
            fieldQuery.refetch();
            plantingsQuery.refetch();
          }}
        />
      </Modal>

      <ConfirmDialog
        open={modalMode === "archive"}
        title="Tarla arşivlensin mi?"
        description={`${field.name} tarlası aktif listeden gizlenir; geçmiş ekim ve hasat kayıtları korunur. Arşivlenmiş tarlaya yeni ekim veya hasat eklenemez.`}
        confirmLabel="Arşivle"
        variant="danger"
        onClose={() => setModalMode(null)}
        onConfirm={async () => {
          const updated = await api.post<Field>(`/fields/${field.id}/archive`);
          setModalMode(null);
          toast.success(`${updated.name} tarlası arşivlendi.`);
          fieldQuery.refetch();
        }}
      />

      <ConfirmDialog
        open={modalMode === "restore"}
        title="Tarla geri yüklensin mi?"
        description={`${field.name} tarlası yeniden aktif tarlalar listesine alınır.`}
        confirmLabel="Geri yükle"
        variant="primary"
        onClose={() => setModalMode(null)}
        onConfirm={async () => {
          const updated = await api.post<Field>(`/fields/${field.id}/restore`);
          setModalMode(null);
          toast.success(`${updated.name} tarlası geri yüklendi.`);
          fieldQuery.refetch();
        }}
      />
    </>
  );
}
