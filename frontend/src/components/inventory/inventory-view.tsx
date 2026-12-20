"use client";

import { AlertTriangle, Archive, ArchiveRestore, ArrowDownUp, Pencil, Plus } from "lucide-react";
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
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDateTime, formatDecimal } from "@/lib/format";
import {
  archivedFilterLabels,
  inventoryCategoryLabels,
  stockMovementTypeLabels,
  toOptions,
  unitLabels,
} from "@/lib/labels";
import { useCanManage } from "@/lib/use-can-manage";
import type { ArchivedFilter, Paginated } from "@/types/common";
import type { InventoryItem, StockMovement, StockMovementType } from "@/types/inventory";
import type { Role } from "@/types/users";
import { InventoryItemForm } from "./inventory-item-form";
import { StockMovementForm } from "./stock-movement-form";
import { useInventoryOptions } from "./use-inventory-options";

const PAGE_SIZE = 10;

const NO_ITEM_FILTERS: {
  search: string;
  category: string;
  lowStock: string;
  archived: ArchivedFilter;
} = {
  search: "",
  category: "",
  lowStock: "",
  archived: "false",
};

const NO_MOVEMENT_FILTERS = {
  itemId: "",
  type: "",
  from: "",
  to: "",
};

type InventoryModal =
  | { kind: "create-item" }
  | { kind: "edit-item"; item: InventoryItem }
  | { kind: "archive-item"; item: InventoryItem }
  | { kind: "restore-item"; item: InventoryItem }
  | { kind: "movement"; initialItemId?: string; initialType?: StockMovementType }
  | null;

interface InventoryViewProps {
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
    header: "Ürün",
    cell: (movement) => (
      <Link
        href={`/inventory/${movement.item.id}`}
        className="font-semibold text-brand hover:underline"
      >
        {movement.item.name}
      </Link>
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

export function InventoryView({ role }: InventoryViewProps) {
  const toast = useToast();
  const canManage = useCanManage(role);

  const [itemFilters, setItemFilters] = useState(NO_ITEM_FILTERS);
  const [itemsPage, setItemsPage] = useState(1);

  const [movementFilters, setMovementFilters] = useState(NO_MOVEMENT_FILTERS);
  const [movementsPage, setMovementsPage] = useState(1);

  const [modal, setModal] = useState<InventoryModal>(null);
  const [isSaving, setIsSaving] = useState(false);

  const trimmedSearch = itemFilters.search.trim();
  const itemsQuery = useApiQuery<Paginated<InventoryItem>>("/inventory/items", {
    search: trimmedSearch,
    category: itemFilters.category,
    lowStock: itemFilters.lowStock,
    archived: itemFilters.archived,
    page: itemsPage,
    limit: PAGE_SIZE,
  });

  const allItemsQuery = useInventoryOptions(true, "all");

  const alertsQuery = useApiQuery<Paginated<InventoryItem>>("/inventory/alerts", {
    limit: 20,
  });

  const movementDateRangeError =
    movementFilters.from && movementFilters.to && movementFilters.from > movementFilters.to
      ? "Bitiş tarihi başlangıç tarihinden önce olamaz."
      : undefined;

  const movementsQuery = useApiQuery<Paginated<StockMovement>>(
    movementDateRangeError ? null : "/inventory/movements",
    {
      ...movementFilters,
      page: movementsPage,
      limit: PAGE_SIZE,
    },
  );

  function refetchAll() {
    itemsQuery.refetch();
    allItemsQuery.refetch();
    alertsQuery.refetch();
    movementsQuery.refetch();
  }

  const isItemFiltered =
    Boolean(trimmedSearch) ||
    Boolean(itemFilters.category) ||
    Boolean(itemFilters.lowStock) ||
    itemFilters.archived !== "false";

  const resetItemFilters = () => {
    setItemFilters(NO_ITEM_FILTERS);
    setItemsPage(1);
  };

  const isMovementFiltered = Object.values(movementFilters).some(Boolean);
  const resetMovementFilters = () => {
    setMovementFilters(NO_MOVEMENT_FILTERS);
    setMovementsPage(1);
  };

  const bindItemFilter = (name: keyof typeof NO_ITEM_FILTERS) => ({
    value: itemFilters[name],
    onChange: (event: { target: { value: string } }) => {
      setItemFilters((current) => ({ ...current, [name]: event.target.value }));
      setItemsPage(1);
    },
  });

  const bindMovementFilter = (name: keyof typeof NO_MOVEMENT_FILTERS) => ({
    value: movementFilters[name],
    onChange: (event: { target: { value: string } }) => {
      setMovementFilters((current) => ({ ...current, [name]: event.target.value }));
      setMovementsPage(1);
    },
  });

  const itemColumns: Column<InventoryItem>[] = [
    {
      header: "Ürün",
      cell: (item) => (
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/inventory/${item.id}`}
            className="font-semibold text-brand hover:underline"
          >
            {item.name}
          </Link>
          {item.isArchived && <Badge>Arşivlendi</Badge>}
        </div>
      ),
    },
    {
      header: "Kategori",
      cell: (item) => inventoryCategoryLabels[item.category],
    },
    {
      header: "Birim",
      cell: (item) => unitLabels[item.unit],
    },
    {
      header: "Mevcut stok",
      align: "right",
      cell: (item) => (
        <span className="font-semibold whitespace-nowrap">
          {formatDecimal(item.currentQuantity)} {unitLabels[item.unit]}
        </span>
      ),
    },
    {
      header: "Minimum stok",
      align: "right",
      cell: (item) => (
        <span className="whitespace-nowrap">
          {formatDecimal(item.minQuantity)} {unitLabels[item.unit]}
        </span>
      ),
    },
    {
      header: "Durum",
      cell: (item) =>
        item.isArchived ? (
          <Badge>Arşivlendi</Badge>
        ) : item.isLowStock ? (
          <Badge tone="warning">Stok düşük</Badge>
        ) : (
          <Badge tone="success">Yeterli</Badge>
        ),
    },
    {
      header: "İşlemler",
      align: "right",
      cell: (item) => (
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/inventory/${item.id}`}
            className="rounded-md px-2.5 py-1.5 text-sm font-medium text-brand hover:bg-brand-soft"
          >
            Ayrıntılar
          </Link>
          {canManage && (
            <>
              {!item.isArchived && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${item.name} için stok hareketi ekle`}
                  onClick={() =>
                    setModal({ kind: "movement", initialItemId: item.id, initialType: "IN" })
                  }
                >
                  <ArrowDownUp aria-hidden className="size-4" />
                  Hareket
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${item.name} ürününü düzenle`}
                onClick={() => setModal({ kind: "edit-item", item })}
              >
                <Pencil aria-hidden className="size-4" />
                Düzenle
              </Button>
              {item.isArchived ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${item.name} ürününü geri yükle`}
                  onClick={() => setModal({ kind: "restore-item", item })}
                >
                  <ArchiveRestore aria-hidden className="size-4" />
                  Geri yükle
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${item.name} ürününü arşivle`}
                  onClick={() => setModal({ kind: "archive-item", item })}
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
    if (!isSaving) setModal(null);
  };

  const alerts = alertsQuery.data?.items ?? [];
  const activeItems = allItemsQuery.items.filter((item) => !item.isArchived);

  return (
    <>
      <PageHeader
        title="Envanter"
        description="Stok kalemlerini, düşük stok uyarılarını ve değiştirilemez stok hareketlerini takip edin."
        actions={
          canManage && (
            <>
              <Button
                variant="secondary"
                onClick={() => setModal({ kind: "movement", initialType: "IN" })}
              >
                <ArrowDownUp aria-hidden className="size-4" />
                Stok hareketi ekle
              </Button>
              <Button onClick={() => setModal({ kind: "create-item" })}>
                <Plus aria-hidden className="size-4" />
                Ürün ekle
              </Button>
            </>
          )
        }
      />

      <section
        aria-label="Düşük stok uyarıları"
        className="rounded-lg border border-line bg-surface p-4 sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle aria-hidden className="size-5 text-warning" />
            <h2 className="text-base font-semibold">Düşük stok uyarıları</h2>
            {alertsQuery.data && (
              <Badge tone={alertsQuery.data.total > 0 ? "warning" : "success"}>
                {alertsQuery.data.total} ürün
              </Badge>
            )}
          </div>
          {alerts.length > 0 && itemFilters.lowStock !== "true" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setItemFilters((prev) => ({ ...prev, lowStock: "true", archived: "false" }));
                setItemsPage(1);
              }}
            >
              Listede filtrele
            </Button>
          )}
        </div>

        {alertsQuery.error ? (
          <ErrorState error={alertsQuery.error} onRetry={alertsQuery.refetch} />
        ) : alertsQuery.isLoading && !alertsQuery.data ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : alerts.length === 0 ? (
          <p className="text-sm text-ink-muted">
            Tüm aktif ürünlerin mevcut stoğu minimum seviyenin üzerinde.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {alerts.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-md border border-line bg-warning-soft/45 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <Link
                    href={`/inventory/${item.id}`}
                    className="block truncate font-semibold text-ink hover:text-brand hover:underline"
                  >
                    {item.name}
                  </Link>
                  <p className="text-xs text-ink-muted tabular-nums">
                    Mevcut: {formatDecimal(item.currentQuantity)} / En az:{" "}
                    {formatDecimal(item.minQuantity)} {unitLabels[item.unit]}
                  </p>
                </div>
                {canManage && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setModal({ kind: "movement", initialItemId: item.id, initialType: "IN" })
                    }
                  >
                    Stok girişi
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Envanter listesi</h2>
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Ürün ara"
              type="search"
              placeholder="Ürün adına göre ara..."
              {...bindItemFilter("search")}
            />
            <Select
              label="Kategori"
              placeholder="Tümü"
              options={toOptions(inventoryCategoryLabels)}
              {...bindItemFilter("category")}
            />
            <Select
              label="Stok durumu"
              placeholder="Tümü"
              options={[{ value: "true", label: "Yalnızca düşük stok" }]}
              {...bindItemFilter("lowStock")}
            />
            <Select
              label="Arşiv durumu"
              options={toOptions(archivedFilterLabels)}
              {...bindItemFilter("archived")}
            />
          </div>
          {isItemFiltered && (
            <div className="mt-3 flex justify-end">
              <Button variant="secondary" size="sm" onClick={resetItemFilters}>
                Ürün filtrelerini temizle
              </Button>
            </div>
          )}
        </div>

        <DataTable
          caption="Envanter listesi"
          columns={itemColumns}
          rows={itemsQuery.data?.items}
          getRowKey={(item) => item.id}
          isLoading={itemsQuery.isLoading}
          error={itemsQuery.error}
          onRetry={itemsQuery.refetch}
          empty={
            isItemFiltered ? (
              <EmptyState
                title="Filtrelere uyan ürün yok"
                description="Arama veya filtre kriterlerinizi değiştirin."
                action={
                  <Button variant="secondary" size="sm" onClick={resetItemFilters}>
                    Ürün filtrelerini temizle
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="Henüz envanter ürünü yok"
                description="İlk ürünü ekleyip Giriş (IN) hareketi ile stok takibine başlayabilirsiniz."
                action={
                  canManage ? (
                    <Button size="sm" onClick={() => setModal({ kind: "create-item" })}>
                      Ürün ekle
                    </Button>
                  ) : undefined
                }
              />
            )
          }
        />

        {itemsQuery.data && <Pagination {...itemsQuery.data} onPageChange={setItemsPage} />}
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold">Stok hareket geçmişi</h2>
          <p className="text-sm text-ink-muted">
            Stok hareketleri değiştirilemez ve silinemez; düzeltmeler ters yönlü yeni bir hareket ile
            kaydedilir.
          </p>
        </div>

        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Hareket ürünü"
              placeholder="Tümü"
              options={allItemsQuery.items.map((item) => ({
                value: item.id,
                label: item.isArchived ? `${item.name} (Arşivlendi)` : item.name,
              }))}
              {...bindMovementFilter("itemId")}
            />
            <Select
              label="Hareket türü"
              placeholder="Tümü"
              options={toOptions(stockMovementTypeLabels)}
              {...bindMovementFilter("type")}
            />
            <Input label="Başlangıç tarihi" type="date" {...bindMovementFilter("from")} />
            <Input
              label="Bitiş tarihi"
              type="date"
              error={movementDateRangeError}
              {...bindMovementFilter("to")}
            />
          </div>
          {isMovementFiltered && (
            <div className="mt-3 flex justify-end">
              <Button variant="secondary" size="sm" onClick={resetMovementFilters}>
                Hareket filtrelerini temizle
              </Button>
            </div>
          )}
        </div>

        <DataTable
          caption="Stok hareket geçmişi"
          columns={movementColumns}
          rows={movementsQuery.data?.items}
          getRowKey={(movement) => movement.id}
          isLoading={movementsQuery.isLoading}
          error={movementsQuery.error}
          onRetry={movementsQuery.refetch}
          empty={
            movementDateRangeError ? (
              <EmptyState
                title="Tarih aralığı geçersiz"
                description="Bitiş tarihi başlangıç tarihinden önce olamaz."
              />
            ) : isMovementFiltered ? (
              <EmptyState
                title="Filtrelere uyan stok hareketi yok"
                description="Filtre kriterlerinizi değiştirin veya temizleyin."
                action={
                  <Button variant="secondary" size="sm" onClick={resetMovementFilters}>
                    Hareket filtrelerini temizle
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="Henüz stok hareketi yok"
                description="Ürünler için giriş veya çıkış hareketi kaydedildiğinde burada listelenir."
              />
            )
          }
        />

        {movementsQuery.data && (
          <Pagination {...movementsQuery.data} onPageChange={setMovementsPage} />
        )}
      </section>

      <Modal
        open={modal?.kind === "create-item" || modal?.kind === "edit-item"}
        onClose={closeModal}
        isBusy={isSaving}
        title={modal?.kind === "edit-item" ? "Ürünü düzenle" : "Yeni envanter ürünü"}
      >
        {(modal?.kind === "create-item" || modal?.kind === "edit-item") && (
          <InventoryItemForm
            item={modal.kind === "edit-item" ? modal.item : undefined}
            onPendingChange={setIsSaving}
            onCancel={closeModal}
            onSaved={(saved) => {
              setIsSaving(false);
              setModal(null);
              toast.success(
                modal.kind === "edit-item"
                  ? `${saved.name} ürünü güncellendi.`
                  : `${saved.name} ürünü eklendi.`,
              );
              refetchAll();
            }}
          />
        )}
      </Modal>

      <Modal
        open={modal?.kind === "movement"}
        onClose={closeModal}
        isBusy={isSaving}
        title="Stok hareketi ekle"
      >
        {modal?.kind === "movement" && (
          <StockMovementForm
            initialItemId={modal.initialItemId}
            initialType={modal.initialType}
            items={activeItems}
            onPendingChange={setIsSaving}
            onCancel={closeModal}
            onSaved={(saved) => {
              setIsSaving(false);
              setModal(null);
              setMovementsPage(1);
              toast.success(
                `${saved.item.name} için ${formatDecimal(saved.quantity)} ${unitLabels[saved.item.unit]} stok ${saved.type === "IN" ? "girişi" : "çıkışı"} kaydedildi.`,
              );
              refetchAll();
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={modal?.kind === "archive-item"}
        title="Ürün arşivlensin mi?"
        description={
          modal?.kind === "archive-item"
            ? `${modal.item.name} ürünü aktif listeden ve düşük stok uyarılarından çıkarılır; geçmiş stok hareketleri korunur. Arşivlenmiş ürüne yeni stok hareketi eklenemez.`
            : ""
        }
        confirmLabel="Arşivle"
        variant="danger"
        onClose={() => setModal(null)}
        onConfirm={async () => {
          if (modal?.kind !== "archive-item") return;
          const updated = await api.post<InventoryItem>(
            `/inventory/items/${modal.item.id}/archive`,
          );
          setModal(null);
          toast.success(`${updated.name} ürünü arşivlendi.`);
          refetchAll();
        }}
      />

      <ConfirmDialog
        open={modal?.kind === "restore-item"}
        title="Ürün geri yüklensin mi?"
        description={
          modal?.kind === "restore-item"
            ? `${modal.item.name} ürünü yeniden aktif envanter listesine alınır.`
            : ""
        }
        confirmLabel="Geri yükle"
        variant="primary"
        onClose={() => setModal(null)}
        onConfirm={async () => {
          if (modal?.kind !== "restore-item") return;
          const updated = await api.post<InventoryItem>(
            `/inventory/items/${modal.item.id}/restore`,
          );
          setModal(null);
          toast.success(`${updated.name} ürünü geri yüklendi.`);
          refetchAll();
        }}
      />
    </>
  );
}
