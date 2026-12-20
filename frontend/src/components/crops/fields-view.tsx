"use client";

import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, StatusBadge } from "@/components/ui/badge";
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
import { formatDate, formatDecimal } from "@/lib/format";
import { archivedFilterLabels, plantingStatusLabels, toOptions } from "@/lib/labels";
import { useCanManage } from "@/lib/use-can-manage";
import type { ArchivedFilter, Paginated } from "@/types/common";
import type { Field } from "@/types/crops";
import type { Role } from "@/types/users";
import { FieldForm } from "./field-form";

const PAGE_SIZE = 10;

type FieldModal =
  | { kind: "create" }
  | { kind: "edit"; field: Field }
  | { kind: "archive"; field: Field }
  | { kind: "restore"; field: Field }
  | null;

interface FieldsViewProps {
  role?: Role;
}

export function FieldsView({ role }: FieldsViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState<ArchivedFilter>("false");
  const [page, setPage] = useState(1);
  const [modalMode, setModalMode] = useState<FieldModal>(null);
  const [isSaving, setIsSaving] = useState(false);

  const trimmedSearch = search.trim();
  const isFiltered = Boolean(trimmedSearch) || archived !== "false";

  const { data, error, isLoading, refetch } = useApiQuery<Paginated<Field>>("/fields", {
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

  const columns: Column<Field>[] = [
    {
      header: "Tarla",
      cell: (field) => (
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/fields/${field.id}`}
            className="font-semibold text-brand hover:underline"
          >
            {field.name}
          </Link>
          {field.isArchived && <Badge>Arşivlendi</Badge>}
        </div>
      ),
    },
    {
      header: "Konum",
      cell: (field) => field.location ?? "Belirtilmemiş",
    },
    {
      header: "Alan (ha)",
      align: "right",
      cell: (field) => formatDecimal(field.area),
    },
    {
      header: "Aktif ürün",
      cell: ({ activePlanting }) => activePlanting?.cropTypeName ?? "—",
    },
    {
      header: "Durum",
      cell: ({ activePlanting, isArchived }) =>
        activePlanting ? (
          <StatusBadge {...plantingStatusLabels[activePlanting.status]} />
        ) : isArchived ? (
          <Badge>Arşivlendi</Badge>
        ) : (
          <Badge>Boş</Badge>
        ),
    },
    {
      header: "Beklenen hasat",
      cell: ({ activePlanting }) =>
        activePlanting ? formatDate(activePlanting.expectedHarvestDate) : "Yok",
    },
    {
      header: "İşlemler",
      align: "right",
      cell: (field) => (
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/fields/${field.id}`}
            className="rounded-md px-2.5 py-1.5 text-sm font-medium text-brand hover:bg-brand-soft"
          >
            Ayrıntılar
          </Link>
          {canManage && (
            <>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${field.name} tarlasını düzenle`}
                onClick={() => setModalMode({ kind: "edit", field })}
              >
                <Pencil aria-hidden className="size-4" />
                Düzenle
              </Button>
              {field.isArchived ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${field.name} tarlasını geri yükle`}
                  onClick={() => setModalMode({ kind: "restore", field })}
                >
                  <ArchiveRestore aria-hidden className="size-4" />
                  Geri yükle
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${field.name} tarlasını arşivle`}
                  onClick={() => setModalMode({ kind: "archive", field })}
                >
                  <Archive aria-hidden className="size-4" />
                  Arşivle
                </Button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  const closeModal = () => {
    if (!isSaving) setModalMode(null);
  };

  return (
    <>
      <PageHeader
        title="Tarlalar"
        description="Tarla kayıtlarını, alan bilgilerini ve aktif ekim durumlarını yönetin."
        actions={
          canManage && (
            <Button onClick={() => setModalMode({ kind: "create" })}>
              <Plus aria-hidden className="size-4" />
              Tarla ekle
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <Input
          label="Tarla ara"
          type="search"
          placeholder="Tarla adına göre ara..."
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
        caption="Tarlalar"
        columns={columns}
        rows={data?.items}
        getRowKey={(field) => field.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={
          isFiltered ? (
            <EmptyState
              title="Filtrelere uyan tarla yok"
              description="Farklı bir tarla adı veya arşiv filtresi deneyin."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Filtreleri temizle
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="Henüz tarla kaydı yok"
              description="İlk tarlayı ekleyerek ekim takibine başlayabilirsiniz."
              action={
                canManage ? (
                  <Button size="sm" onClick={() => setModalMode({ kind: "create" })}>
                    Tarla ekle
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
        title={modalMode?.kind === "edit" ? "Tarlayı düzenle" : "Yeni tarla"}
      >
        {(modalMode?.kind === "create" || modalMode?.kind === "edit") && (
          <FieldForm
            field={modalMode.kind === "edit" ? modalMode.field : undefined}
            onPendingChange={setIsSaving}
            onCancel={closeModal}
            onSaved={(saved) => {
              setIsSaving(false);
              setModalMode(null);
              toast.success(
                modalMode.kind === "create"
                  ? `${saved.name} tarlası eklendi.`
                  : `${saved.name} tarlası güncellendi.`,
              );
              refetch();
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={modalMode?.kind === "archive"}
        title="Tarla arşivlensin mi?"
        description={
          modalMode?.kind === "archive"
            ? `${modalMode.field.name} tarlası aktif listeden gizlenir; geçmiş ekim ve hasat kayıtları korunur. Arşivlenmiş tarlaya yeni ekim veya hasat eklenemez.`
            : ""
        }
        confirmLabel="Arşivle"
        variant="danger"
        onClose={() => setModalMode(null)}
        onConfirm={async () => {
          if (modalMode?.kind !== "archive") return;
          const updated = await api.post<Field>(`/fields/${modalMode.field.id}/archive`);
          setModalMode(null);
          toast.success(`${updated.name} tarlası arşivlendi.`);
          refetch();
        }}
      />

      <ConfirmDialog
        open={modalMode?.kind === "restore"}
        title="Tarla geri yüklensin mi?"
        description={
          modalMode?.kind === "restore"
            ? `${modalMode.field.name} tarlası yeniden aktif tarlalar listesine alınır.`
            : ""
        }
        confirmLabel="Geri yükle"
        variant="primary"
        onClose={() => setModalMode(null)}
        onConfirm={async () => {
          if (modalMode?.kind !== "restore") return;
          const updated = await api.post<Field>(`/fields/${modalMode.field.id}/restore`);
          setModalMode(null);
          toast.success(`${updated.name} tarlası geri yüklendi.`);
          refetch();
        }}
      />
    </>
  );
}
