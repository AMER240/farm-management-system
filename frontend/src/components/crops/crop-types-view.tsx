"use client";

import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input, Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDateTime } from "@/lib/format";
import { archivedFilterLabels, toOptions } from "@/lib/labels";
import { useCanManage } from "@/lib/use-can-manage";
import type { ArchivedFilter, Paginated } from "@/types/common";
import type { CropType } from "@/types/crops";
import type { Role } from "@/types/users";
import { CropTypeForm } from "./crop-type-form";

const PAGE_SIZE = 10;

type CropTypeModal =
  | { kind: "create" }
  | { kind: "edit"; cropType: CropType }
  | { kind: "archive"; cropType: CropType }
  | { kind: "restore"; cropType: CropType }
  | null;

interface CropTypesViewProps {
  role?: Role;
}

export function CropTypesView({ role }: CropTypesViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState<ArchivedFilter>("false");
  const [page, setPage] = useState(1);
  const [modalMode, setModalMode] = useState<CropTypeModal>(null);
  const [isSaving, setIsSaving] = useState(false);

  const trimmedSearch = search.trim();
  const isFiltered = Boolean(trimmedSearch) || archived !== "false";

  const { data, error, isLoading, refetch } = useApiQuery<Paginated<CropType>>("/crop-types", {
    search: trimmedSearch,
    archived,
    page,
    limit: PAGE_SIZE,
  });

  const resetFilters = () => {
    setSearch("");
    setArchived("false");
    setPage(1);
  };

  const columns: Column<CropType>[] = [
    {
      header: "Ürün türü",
      cell: (cropType) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{cropType.name}</span>
          {cropType.isArchived && <Badge>Arşivlendi</Badge>}
        </div>
      ),
    },
    {
      header: "Beklenen yetişme süresi",
      align: "right",
      cell: (cropType) => `${cropType.expectedGrowthDays} gün`,
    },
    {
      header: "Durum",
      cell: (cropType) =>
        cropType.isArchived ? <Badge>Arşivlendi</Badge> : <Badge tone="success">Aktif</Badge>,
    },
    {
      header: "Oluşturulma",
      cell: (cropType) => formatDateTime(cropType.createdAt),
    },
    ...(canManage
      ? [
          {
            header: "İşlemler",
            align: "right" as const,
            cell: (cropType: CropType) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${cropType.name} ürün türünü düzenle`}
                  onClick={() => setModalMode({ kind: "edit", cropType })}
                >
                  <Pencil aria-hidden className="size-4" />
                  Düzenle
                </Button>
                {cropType.isArchived ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${cropType.name} ürün türünü geri yükle`}
                    onClick={() => setModalMode({ kind: "restore", cropType })}
                  >
                    <ArchiveRestore aria-hidden className="size-4" />
                    Geri yükle
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${cropType.name} ürün türünü arşivle`}
                    onClick={() => setModalMode({ kind: "archive", cropType })}
                  >
                    <Archive aria-hidden className="size-4" />
                    Arşivle
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  const closeModal = () => {
    if (!isSaving) setModalMode(null);
  };

  return (
    <>
      <PageHeader
        title="Ürün türleri"
        description="Ekimlerde kullanılacak mahsul türlerini ve beklenen yetişme sürelerini yönetin."
        actions={
          canManage && (
            <Button onClick={() => setModalMode({ kind: "create" })}>
              <Plus aria-hidden className="size-4" />
              Ürün türü ekle
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <Input
          label="Ürün türü ara"
          type="search"
          placeholder="Ürün adına göre ara..."
          className="w-full sm:max-w-xs"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Arşiv durumu"
          className="w-full sm:w-48"
          options={toOptions(archivedFilterLabels)}
          value={archived}
          onChange={(event) => {
            setArchived(event.target.value as ArchivedFilter);
            setPage(1);
          }}
        />
        {isFiltered && (
          <Button variant="secondary" onClick={resetFilters}>
            Filtreleri temizle
          </Button>
        )}
      </div>

      <DataTable
        caption="Ürün türleri"
        columns={columns}
        rows={data?.items}
        getRowKey={(cropType) => cropType.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={
          isFiltered ? (
            <EmptyState
              title="Filtrelere uyan ürün türü yok"
              description="Farklı bir ürün adı veya arşiv filtresi deneyin."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Filtreleri temizle
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="Henüz ürün türü yok"
              description="İlk ürün türünü ekleyerek ekim planlamaya başlayabilirsiniz."
              action={
                canManage ? (
                  <Button size="sm" onClick={() => setModalMode({ kind: "create" })}>
                    Ürün türü ekle
                  </Button>
                ) : undefined
              }
            />
          )
        }
      />

      {data && <Pagination {...data} onPageChange={setPage} />}

      <Modal
        open={modalMode?.kind === "create" || modalMode?.kind === "edit"}
        onClose={closeModal}
        isBusy={isSaving}
        title={modalMode?.kind === "edit" ? "Ürün türünü düzenle" : "Yeni ürün türü"}
      >
        {(modalMode?.kind === "create" || modalMode?.kind === "edit") && (
          <CropTypeForm
            cropType={modalMode.kind === "edit" ? modalMode.cropType : undefined}
            onPendingChange={setIsSaving}
            onCancel={closeModal}
            onSaved={(saved) => {
              setIsSaving(false);
              setModalMode(null);
              toast.success(
                modalMode.kind === "create"
                  ? `${saved.name} ürün türü eklendi.`
                  : `${saved.name} ürün türü güncellendi.`,
              );
              refetch();
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={modalMode?.kind === "archive"}
        title="Ürün türü arşivlensin mi?"
        description={
          modalMode?.kind === "archive"
            ? `${modalMode.cropType.name} ürün türü aktif listeden gizlenir; geçmiş ve devam eden ekimler etkilenmez. Arşivlenmiş ürün türü ile yeni ekim başlatılamaz.`
            : ""
        }
        confirmLabel="Arşivle"
        variant="danger"
        onClose={() => setModalMode(null)}
        onConfirm={async () => {
          if (modalMode?.kind !== "archive") return;
          const updated = await api.post<CropType>(
            `/crop-types/${modalMode.cropType.id}/archive`,
          );
          setModalMode(null);
          toast.success(`${updated.name} ürün türü arşivlendi.`);
          refetch();
        }}
      />

      <ConfirmDialog
        open={modalMode?.kind === "restore"}
        title="Ürün türü geri yüklensin mi?"
        description={
          modalMode?.kind === "restore"
            ? `${modalMode.cropType.name} ürün türü yeniden aktif ürün türleri listesine alınır.`
            : ""
        }
        confirmLabel="Geri yükle"
        variant="primary"
        onClose={() => setModalMode(null)}
        onConfirm={async () => {
          if (modalMode?.kind !== "restore") return;
          const updated = await api.post<CropType>(
            `/crop-types/${modalMode.cropType.id}/restore`,
          );
          setModalMode(null);
          toast.success(`${updated.name} ürün türü geri yüklendi.`);
          refetch();
        }}
      />
    </>
  );
}
