"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDateTime } from "@/lib/format";
import { useCanManage } from "@/lib/use-can-manage";
import type { Paginated } from "@/types/common";
import type { CropType } from "@/types/crops";
import type { Role } from "@/types/users";
import { CropTypeForm } from "./crop-type-form";

const PAGE_SIZE = 10;

interface CropTypesViewProps {
  role?: Role;
}

export function CropTypesView({ role }: CropTypesViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [modalMode, setModalMode] = useState<"create" | CropType | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const trimmedSearch = search.trim();
  const { data, error, isLoading, refetch } = useApiQuery<Paginated<CropType>>("/crop-types", {
    search: trimmedSearch,
    page,
    limit: PAGE_SIZE,
  });

  const columns: Column<CropType>[] = [
    {
      header: "Ürün türü",
      cell: (cropType) => <span className="font-medium">{cropType.name}</span>,
    },
    {
      header: "Beklenen yetişme süresi",
      align: "right",
      cell: (cropType) => `${cropType.expectedGrowthDays} gün`,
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
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${cropType.name} ürün türünü düzenle`}
                onClick={() => setModalMode(cropType)}
              >
                <Pencil aria-hidden className="size-4" />
                Düzenle
              </Button>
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
            <Button onClick={() => setModalMode("create")}>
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
        caption="Ürün türleri"
        columns={columns}
        rows={data?.items}
        getRowKey={(cropType) => cropType.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={
          trimmedSearch ? (
            <EmptyState
              title="Aramanızla eşleşen ürün türü yok"
              description="Farklı bir ürün adı deneyin veya aramayı temizleyin."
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
              title="Henüz ürün türü yok"
              description="İlk ürün türünü ekleyerek ekim planlamaya başlayabilirsiniz."
              action={
                canManage ? (
                  <Button size="sm" onClick={() => setModalMode("create")}>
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
        open={modalMode !== null}
        onClose={closeModal}
        isBusy={isSaving}
        title={modalMode === "create" ? "Yeni ürün türü" : "Ürün türünü düzenle"}
      >
        {modalMode !== null && (
          <CropTypeForm
            cropType={modalMode === "create" ? undefined : modalMode}
            onPendingChange={setIsSaving}
            onCancel={closeModal}
            onSaved={(saved) => {
              setIsSaving(false);
              setModalMode(null);
              toast.success(
                modalMode === "create"
                  ? `${saved.name} ürün türü eklendi.`
                  : `${saved.name} ürün türü güncellendi.`,
              );
              refetch();
            }}
          />
        )}
      </Modal>
    </>
  );
}
