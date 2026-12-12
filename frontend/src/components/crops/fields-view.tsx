"use client";

import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate, formatDecimal } from "@/lib/format";
import { plantingStatusLabels } from "@/lib/labels";
import { useCanManage } from "@/lib/use-can-manage";
import type { Paginated } from "@/types/common";
import type { Field } from "@/types/crops";
import type { Role } from "@/types/users";
import { FieldForm } from "./field-form";

const PAGE_SIZE = 10;

interface FieldsViewProps {
  role?: Role;
}

export function FieldsView({ role }: FieldsViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [modalMode, setModalMode] = useState<"create" | Field | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const trimmedSearch = search.trim();
  const { data, error, isLoading, refetch } = useApiQuery<Paginated<Field>>("/fields", {
    search: trimmedSearch,
    page,
    limit: PAGE_SIZE,
  });

  const columns: Column<Field>[] = [
    {
      header: "Tarla",
      cell: (field) => (
        <Link
          href={`/fields/${field.id}`}
          className="font-semibold text-brand hover:underline"
        >
          {field.name}
        </Link>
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
      cell: ({ activePlanting }) =>
        activePlanting ? (
          <StatusBadge {...plantingStatusLabels[activePlanting.status]} />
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
            <Button
              variant="ghost"
              size="sm"
              aria-label={`${field.name} tarlasını düzenle`}
              onClick={() => setModalMode(field)}
            >
              <Pencil aria-hidden className="size-4" />
              Düzenle
            </Button>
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
            <Button onClick={() => setModalMode("create")}>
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
        {trimmedSearch && (
          <Button
            variant="secondary"
            onClick={() => {
              setSearch("");
              setPage(1);
            }}
          >
            Aramayı temizle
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
          trimmedSearch ? (
            <EmptyState
              title="Aramanızla eşleşen tarla yok"
              description="Farklı bir tarla adı deneyin veya aramayı temizleyin."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                >
                  Aramayı temizle
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="Henüz tarla kaydı yok"
              description="İlk tarlayı ekleyerek ekim takibine başlayabilirsiniz."
              action={
                canManage ? (
                  <Button size="sm" onClick={() => setModalMode("create")}>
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
        open={modalMode !== null}
        onClose={closeModal}
        isBusy={isSaving}
        title={modalMode === "create" ? "Yeni tarla" : "Tarlayı düzenle"}
      >
        {modalMode !== null && (
          <FieldForm
            field={modalMode === "create" ? undefined : modalMode}
            onPendingChange={setIsSaving}
            onCancel={closeModal}
            onSaved={(saved) => {
              setIsSaving(false);
              setModalMode(null);
              toast.success(
                modalMode === "create"
                  ? `${saved.name} tarlası eklendi.`
                  : `${saved.name} tarlası güncellendi.`,
              );
              refetch();
            }}
          />
        )}
      </Modal>
    </>
  );
}
