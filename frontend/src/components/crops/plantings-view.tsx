"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input, Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate, formatDecimal } from "@/lib/format";
import { plantingStatusLabels, toOptions } from "@/lib/labels";
import { useCanManage } from "@/lib/use-can-manage";
import type { Paginated } from "@/types/common";
import type { CropType, Field, Planting } from "@/types/crops";
import type { Role } from "@/types/users";
import { FormError } from "@/components/ui/form-error";
import { usePlantingOptions } from "./use-planting-options";
import { PlantingCreateForm } from "./planting-form";

const PAGE_SIZE = 10;

const NO_FILTERS = {
  fieldId: "",
  cropTypeId: "",
  status: "",
  from: "",
  to: "",
};

interface PlantingsViewProps {
  role?: Role;
}

const columns: Column<Planting>[] = [
  {
    header: "Tarla",
    cell: (planting) => (
      <Link
        href={`/plantings/${planting.id}`}
        className="font-semibold text-brand hover:underline"
      >
        {planting.field.name}
      </Link>
    ),
  },
  {
    header: "Ürün türü",
    cell: (planting) => planting.cropType.name,
  },
  {
    header: "Ekim tarihi",
    cell: (planting) => formatDate(planting.plantingDate),
  },
  {
    header: "Beklenen hasat",
    cell: (planting) => formatDate(planting.expectedHarvestDate),
  },
  {
    header: "Durum",
    cell: (planting) => <StatusBadge {...plantingStatusLabels[planting.status]} />,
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

export function PlantingsView({ role }: PlantingsViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [isCreating, setIsCreating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const fieldsQuery = usePlantingOptions<Field>("/fields", "all");
  const cropTypesQuery = usePlantingOptions<CropType>("/crop-types", "all");

  const dateRangeError =
    filters.from && filters.to && filters.from > filters.to
      ? "Bitiş tarihi başlangıç tarihinden önce olamaz."
      : undefined;

  const { data, error, isLoading, refetch } = useApiQuery<Paginated<Planting>>(
    dateRangeError ? null : "/plantings",
    {
      ...filters,
      page,
      limit: PAGE_SIZE,
    },
  );

  const bindFilter = (name: keyof typeof NO_FILTERS) => ({
    value: filters[name],
    onChange: (event: { target: { value: string } }) => {
      setFilters((current) => ({ ...current, [name]: event.target.value }));
      setPage(1);
    },
  });

  const isFiltered = Object.values(filters).some(Boolean);
  const resetFilters = () => {
    setFilters(NO_FILTERS);
    setPage(1);
  };

  const closeModal = () => {
    if (!isSaving) setIsCreating(false);
  };

  return (
    <>
      <PageHeader
        title="Ekimler"
        description="Tarlalardaki ekim dönemlerini, durum değişikliklerini ve hasat sonuçlarını takip edin."
        actions={
          canManage && (
            <Button onClick={() => setIsCreating(true)}>
              <Plus aria-hidden className="size-4" />
              Yeni ekim
            </Button>
          )
        }
      />

      <div className="rounded-lg border border-line bg-surface p-4">
        <FormError error={fieldsQuery.error ?? cropTypesQuery.error} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Select
            label="Tarla"
            placeholder="Tümü"
            options={fieldsQuery.items.map((f) => ({
              value: f.id,
              label: f.isArchived ? `${f.name} (Arşivlendi)` : f.name,
            }))}
            {...bindFilter("fieldId")}
          />
          <Select
            label="Ürün türü"
            placeholder="Tümü"
            options={cropTypesQuery.items.map((c) => ({
              value: c.id,
              label: c.isArchived ? `${c.name} (Arşivlendi)` : c.name,
            }))}
            {...bindFilter("cropTypeId")}
          />
          <Select
            label="Durum"
            placeholder="Tümü"
            options={toOptions(plantingStatusLabels)}
            {...bindFilter("status")}
          />
          <Input label="Başlangıç tarihi" type="date" {...bindFilter("from")} />
          <Input
            label="Bitiş tarihi"
            type="date"
            error={dateRangeError}
            {...bindFilter("to")}
          />
        </div>
        {isFiltered && (
          <div className="mt-3 flex justify-end">
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              Filtreleri temizle
            </Button>
          </div>
        )}
      </div>

      <DataTable
        caption="Ekimler"
        columns={columns}
        rows={data?.items}
        getRowKey={(planting) => planting.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={
          dateRangeError ? (
            <EmptyState
              title="Tarih aralığı geçersiz"
              description="Bitiş tarihi başlangıç tarihinden önce olamaz."
            />
          ) : isFiltered ? (
            <EmptyState
              title="Filtrelere uyan ekim kaydı yok"
              description="Filtre kriterlerinizi değiştirin veya filtreleri temizleyin."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Filtreleri temizle
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="Henüz ekim kaydı yok"
              description="İlk ekim kaydını oluşturarak mahsul sürecini takip edebilirsiniz."
              action={
                canManage ? (
                  <Button size="sm" onClick={() => setIsCreating(true)}>
                    Yeni ekim
                  </Button>
                ) : undefined
              }
            />
          )
        }
      />

      {data && <Pagination {...data} onPageChange={setPage} />}

      <Modal open={isCreating} onClose={closeModal} isBusy={isSaving} title="Yeni ekim">
        <PlantingCreateForm
          onPendingChange={setIsSaving}
          onCancel={closeModal}
          onSaved={(saved) => {
            setIsSaving(false);
            setIsCreating(false);
            toast.success(`${saved.field.name} tarlasına ekim eklendi.`);
            refetch();
          }}
        />
      </Modal>
    </>
  );
}
