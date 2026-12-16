"use client";

import { Archive, ArchiveRestore, ArrowDownUp, ArrowLeft, Pencil } from "lucide-react";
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
import { formatDateTime, formatDecimal } from "@/lib/format";
import { inventoryCategoryLabels, stockMovementTypeLabels, unitLabels } from "@/lib/labels";
import { useCanManage } from "@/lib/use-can-manage";
import type { Paginated } from "@/types/common";
import type { InventoryItem, StockMovement } from "@/types/inventory";
import type { Role } from "@/types/users";
import { InventoryItemForm } from "./inventory-item-form";
import { StockMovementForm } from "./stock-movement-form";

const MOVEMENTS_PAGE_SIZE = 10;

interface InventoryItemDetailViewProps {
  id: string;
  role?: Role;
}

const movementColumns: Column<StockMovement>[] = [
  {
    header: "Tarih",
    cell: (movement) => (
      <span className="whitespace-nowrap tabular-nums">{formatDateTime(movement.createdAt)}</span>
    ),
  },
  {
    header: "Tür",
    cell: (movement) => <StatusBadge {...stockMovementTypeLabels[movement.type]} />,
  },
  {
    header: "Miktar",
    align: "right",
    cell: (movement) => (
      <span className="font-semibold whitespace-nowrap">
        {movement.type === "IN" ? "+" : "-"}
        {formatDecimal(movement.quantity)} {unitLabels[movement.item.unit]}
      </span>
    ),
  },
  {
    header: "İşlem sonrası bakiye",
    align: "right",
    cell: (movement) => (
      <span className="whitespace-nowrap">
        {formatDecimal(movement.balanceAfter)} {unitLabels[movement.item.unit]}
      </span>
    ),
  },
  {
    header: "Neden",
    cell: (movement) => movement.reason,
  },
  {
    header: "İşlemi yapan",
    cell: (movement) => movement.createdBy.fullName,
  },
];

export function InventoryItemDetailView({ id, role }: InventoryItemDetailViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);
  const [movementsPage, setMovementsPage] = useState(1);
  const [modalMode, setModalMode] = useState<"edit" | "movement" | "archive" | "restore" | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);

  const itemQuery = useApiQuery<InventoryItem>(`/inventory/items/${id}`);
  const movementsQuery = useApiQuery<Paginated<StockMovement>>(
    itemQuery.data ? "/inventory/movements" : null,
    { itemId: id, page: movementsPage, limit: MOVEMENTS_PAGE_SIZE },
  );

  const backLink = (
    <Link
      href="/inventory"
      className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-brand hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Envantere dön
    </Link>
  );

  if (itemQuery.error) {
    return (
      <>
        {backLink}
        <div className="rounded-lg border border-line bg-surface">
          <ErrorState error={itemQuery.error} onRetry={itemQuery.refetch} />
        </div>
      </>
    );
  }

  if (itemQuery.isLoading || !itemQuery.data) {
    return (
      <>
        {backLink}
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
          <Skeleton className="h-7 w-56" />
          <div className="grid gap-4 sm:grid-cols-4">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        </div>
      </>
    );
  }

  const item = itemQuery.data;
  const closeModal = () => {
    if (!isSaving) setModalMode(null);
  };

  return (
    <>
      {backLink}
      <PageHeader
        title={item.name}
        description={`${inventoryCategoryLabels[item.category]} · ${unitLabels[item.unit]}`}
        actions={
          canManage && (
            <>
              <Button variant="secondary" onClick={() => setModalMode("edit")}>
                <Pencil aria-hidden className="size-4" />
                Ürünü düzenle
              </Button>
              {item.isArchived ? (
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
                  <Button onClick={() => setModalMode("movement")}>
                    <ArrowDownUp aria-hidden className="size-4" />
                    Stok hareketi ekle
                  </Button>
                </>
              )}
            </>
          )
        }
      />

      {item.isArchived && (
        <p className="rounded-lg border border-line bg-warning-soft/50 px-4 py-3 text-sm text-ink">
          Bu envanter kalemi arşivlenmiştir. Geçmiş stok hareketleri okunabilir ve ürün bilgileri
          düzeltilebilir; ancak yeni stok hareketi eklenemez.
        </p>
      )}

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">Ürün bilgileri</h2>
          {item.isArchived && <Badge>Arşivlendi</Badge>}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Kategori</dt>
            <dd className="text-sm font-semibold">{inventoryCategoryLabels[item.category]}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Mevcut stok</dt>
            <dd className="text-sm font-semibold tabular-nums">
              {formatDecimal(item.currentQuantity)} {unitLabels[item.unit]}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Minimum stok</dt>
            <dd className="text-sm tabular-nums">
              {formatDecimal(item.minQuantity)} {unitLabels[item.unit]}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Durum</dt>
            <dd>
              {item.isArchived ? (
                <Badge>Arşivlendi</Badge>
              ) : item.isLowStock ? (
                <Badge tone="warning">Stok düşük</Badge>
              ) : (
                <Badge tone="success">Yeterli</Badge>
              )}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Son güncelleme</dt>
            <dd className="text-sm tabular-nums">{formatDateTime(item.updatedAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold">Stok hareket geçmişi</h2>
          <p className="text-sm text-ink-muted">
            Bu ürüne ait tüm giriş ve çıkış hareketleri değiştirilmeden saklanır.
          </p>
        </div>

        <DataTable
          caption="Ürün stok hareket geçmişi"
          columns={movementColumns}
          rows={movementsQuery.data?.items}
          getRowKey={(movement) => movement.id}
          isLoading={movementsQuery.isLoading}
          error={movementsQuery.error}
          onRetry={movementsQuery.refetch}
          empty={
            <EmptyState
              title="Bu ürün için henüz stok hareketi yok"
              description={
                item.isArchived
                  ? "Arşivlenmiş ürün için yeni stok hareketi eklenemez."
                  : "İlk açılış stoğunu Giriş (IN) hareketi ile kaydedebilirsiniz."
              }
              action={
                canManage && !item.isArchived ? (
                  <Button size="sm" onClick={() => setModalMode("movement")}>
                    Stok hareketi ekle
                  </Button>
                ) : undefined
              }
            />
          }
        />

        {movementsQuery.data && (
          <Pagination {...movementsQuery.data} onPageChange={setMovementsPage} />
        )}
      </section>

      <Modal
        open={modalMode === "edit"}
        onClose={closeModal}
        isBusy={isSaving}
        title="Ürünü düzenle"
      >
        <InventoryItemForm
          item={item}
          onPendingChange={setIsSaving}
          onCancel={closeModal}
          onSaved={(saved) => {
            setIsSaving(false);
            setModalMode(null);
            toast.success(`${saved.name} ürünü güncellendi.`);
            itemQuery.refetch();
            movementsQuery.refetch();
          }}
        />
      </Modal>

      <Modal
        open={modalMode === "movement" && !item.isArchived}
        onClose={closeModal}
        isBusy={isSaving}
        title="Stok hareketi ekle"
        description={item.name}
      >
        <StockMovementForm
          lockedItem={item}
          onPendingChange={setIsSaving}
          onCancel={closeModal}
          onSaved={(saved) => {
            setIsSaving(false);
            setModalMode(null);
            setMovementsPage(1);
            toast.success(
              `${formatDecimal(saved.quantity)} ${unitLabels[saved.item.unit]} stok ${saved.type === "IN" ? "girişi" : "çıkışı"} kaydedildi.`,
            );
            itemQuery.refetch();
            movementsQuery.refetch();
          }}
        />
      </Modal>

      <ConfirmDialog
        open={modalMode === "archive"}
        title="Ürün arşivlensin mi?"
        description={`${item.name} ürünü aktif listeden ve düşük stok uyarılarından çıkarılır; geçmiş stok hareketleri korunur. Arşivlenmiş ürüne yeni stok hareketi eklenemez.`}
        confirmLabel="Arşivle"
        variant="danger"
        onClose={() => setModalMode(null)}
        onConfirm={async () => {
          const updated = await api.post<InventoryItem>(`/inventory/items/${item.id}/archive`);
          setModalMode(null);
          toast.success(`${updated.name} ürünü arşivlendi.`);
          itemQuery.refetch();
        }}
      />

      <ConfirmDialog
        open={modalMode === "restore"}
        title="Ürün geri yüklensin mi?"
        description={`${item.name} ürünü yeniden aktif envanter listesine alınır.`}
        confirmLabel="Geri yükle"
        variant="primary"
        onClose={() => setModalMode(null)}
        onConfirm={async () => {
          const updated = await api.post<InventoryItem>(`/inventory/items/${item.id}/restore`);
          setModalMode(null);
          toast.success(`${updated.name} ürünü geri yüklendi.`);
          itemQuery.refetch();
        }}
      />
    </>
  );
}
