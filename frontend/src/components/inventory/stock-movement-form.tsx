"use client";

import { useState, type SubmitEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { ModalActions } from "@/components/ui/modal";
import { api } from "@/lib/api/client";
import { formatDecimal } from "@/lib/format";
import {
  formatInsufficientStockMessage,
  isInsufficientStock,
  validateMovementQuantity,
} from "@/lib/inventory-rules";
import { stockMovementTypeLabels, toOptions, unitLabels } from "@/lib/labels";
import type {
  CreateStockMovementInput,
  InventoryItem,
  StockMovement,
  StockMovementType,
} from "@/types/inventory";
import { useInventoryOptions } from "./use-inventory-options";

interface StockMovementFormProps {
  /** Pre-selected item when opened from an item row or low-stock alert. */
  initialItemId?: string;
  /** Pre-selected movement type (e.g. IN from a low-stock alert). */
  initialType?: StockMovementType;
  /** Fixed item when opened from an item detail page. */
  lockedItem?: InventoryItem;
  /** Optional already-loaded items to avoid an extra request. */
  items?: InventoryItem[];
  onSaved: (movement: StockMovement) => void;
  onCancel: () => void;
  onPendingChange?: (pending: boolean) => void;
}

interface MovementErrors {
  itemId?: string;
  quantity?: string;
  reason?: string;
}

export function StockMovementForm({
  initialItemId,
  initialType = "IN",
  lockedItem,
  items: providedItems,
  onSaved,
  onCancel,
  onPendingChange,
}: StockMovementFormProps) {
  const shouldFetchItems = !lockedItem && providedItems === undefined;
  const itemsQuery = useInventoryOptions(shouldFetchItems, "false");
  const availableItems = lockedItem
    ? [lockedItem]
    : (providedItems ?? itemsQuery.items).filter((item) => !item.isArchived);

  const [itemId, setItemId] = useState(lockedItem?.id ?? initialItemId ?? "");
  const [type, setType] = useState<StockMovementType>(initialType);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<MovementErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedItem = lockedItem ?? availableItems.find((item) => item.id === itemId);
  const isSelectedArchived = Boolean(selectedItem?.isArchived);

  // Live insufficient-stock check while typing an OUT quantity
  const liveQtyCheck =
    selectedItem && quantity.trim()
      ? validateMovementQuantity(quantity, selectedItem.unit)
      : null;
  const liveInsufficientMessage =
    selectedItem &&
    type === "OUT" &&
    liveQtyCheck?.value &&
    isInsufficientStock("OUT", liveQtyCheck.value, selectedItem.currentQuantity)
      ? formatInsufficientStockMessage(
          liveQtyCheck.value,
          selectedItem.currentQuantity,
          selectedItem.unit,
        )
      : undefined;

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: MovementErrors = {};

    if (!itemId || !selectedItem) {
      nextErrors.itemId = "Ürün seçimi zorunludur.";
    }

    let validatedQty: string | undefined;
    if (selectedItem) {
      const qtyCheck = validateMovementQuantity(quantity, selectedItem.unit);
      if (qtyCheck.error || !qtyCheck.value) {
        nextErrors.quantity = qtyCheck.error;
      } else if (isInsufficientStock(type, qtyCheck.value, selectedItem.currentQuantity)) {
        nextErrors.quantity = formatInsufficientStockMessage(
          qtyCheck.value,
          selectedItem.currentQuantity,
          selectedItem.unit,
        );
      } else {
        validatedQty = qtyCheck.value;
      }
    } else if (!quantity.trim()) {
      nextErrors.quantity = "Miktar zorunludur.";
    }

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      nextErrors.reason = "Açıklama / neden zorunludur.";
    } else if (trimmedReason.length > 500) {
      nextErrors.reason = "Açıklama en fazla 500 karakter olabilir.";
    }

    if (isSelectedArchived) {
      setSubmitError(new Error("Arşivlenmiş envanter kalemi için yeni stok hareketi eklenemez."));
      return;
    }

    if (Object.keys(nextErrors).length > 0 || !selectedItem || !validatedQty) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);
    onPendingChange?.(true);

    try {
      const payload: CreateStockMovementInput = {
        itemId: selectedItem.id,
        type,
        quantity: validatedQty,
        reason: trimmedReason,
      };
      const saved = await api.post<StockMovement>("/inventory/movements", payload);
      onSaved(saved);
    } catch (caught) {
      setSubmitError(caught);
    } finally {
      setIsSubmitting(false);
      onPendingChange?.(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      {isSelectedArchived && (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          Arşivlenmiş envanter kalemi için yeni stok hareketi eklenemez.
        </p>
      )}
      {lockedItem ? (
        <Input label="Ürün" value={lockedItem.name} disabled />
      ) : (
        <Select
          label="Ürün"
          required
          placeholder={itemsQuery.isLoading ? "Ürünler yükleniyor..." : "Ürün seçin"}
          options={availableItems.map((item) => ({
            value: item.id,
            label: `${item.name} (${formatDecimal(item.currentQuantity)} ${unitLabels[item.unit]})`,
          }))}
          value={itemId}
          error={errors.itemId}
          disabled={isSubmitting || itemsQuery.isLoading}
          onChange={(event) => {
            setItemId(event.target.value);
            setErrors((prev) => ({ ...prev, itemId: undefined, quantity: undefined }));
            setSubmitError(null);
          }}
        />
      )}

      {selectedItem && (
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-canvas/60 px-3 py-2.5 text-sm"
        >
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-ink-muted">Mevcut bakiye</span>
            <span className="font-semibold tabular-nums">
              {formatDecimal(selectedItem.currentQuantity)} {unitLabels[selectedItem.unit]}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-muted tabular-nums">
              En az: {formatDecimal(selectedItem.minQuantity)} {unitLabels[selectedItem.unit]}
            </span>
            {selectedItem.isLowStock && <Badge tone="warning">Stok düşük</Badge>}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Hareket türü"
          required
          options={toOptions(stockMovementTypeLabels)}
          value={type}
          disabled={isSubmitting}
          onChange={(event) => {
            setType(event.target.value as StockMovementType);
            setErrors((prev) => ({ ...prev, quantity: undefined }));
            setSubmitError(null);
          }}
        />
        <Input
          label={
            selectedItem ? `Miktar (${unitLabels[selectedItem.unit]})` : "Miktar"
          }
          inputMode={selectedItem?.unit === "PIECE" ? "numeric" : "decimal"}
          required
          placeholder={selectedItem?.unit === "PIECE" ? "Örn. 5" : "Örn. 25,5"}
          hint={
            selectedItem?.unit === "PIECE"
              ? "Adet biriminde pozitif tam sayı girin."
              : "Pozitif bir değer girin (en fazla 3 ondalık)."
          }
          value={quantity}
          error={errors.quantity ?? liveInsufficientMessage}
          disabled={isSubmitting}
          onChange={(event) => {
            setQuantity(event.target.value);
            setErrors((prev) => ({ ...prev, quantity: undefined }));
            setSubmitError(null);
          }}
        />
      </div>

      <Textarea
        label="Neden / açıklama"
        required
        placeholder={type === "IN" ? "Örn. Açılış stoğu veya tedarik alımı" : "Örn. Sabah yemlemesi"}
        value={reason}
        error={errors.reason}
        disabled={isSubmitting}
        onChange={(event) => {
          setReason(event.target.value);
          setErrors((prev) => ({ ...prev, reason: undefined }));
        }}
      />

      <p className="text-xs text-ink-muted">
        Stok hareketleri kaydedildikten sonra değiştirilemez veya silinemez.
      </p>

      <FormError error={submitError} />

      <ModalActions>
        <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" isLoading={isSubmitting} disabled={isSelectedArchived}>
          {type === "IN" ? "Stok girişi kaydet" : "Stok çıkışı kaydet"}
        </Button>
      </ModalActions>
    </form>
  );
}
