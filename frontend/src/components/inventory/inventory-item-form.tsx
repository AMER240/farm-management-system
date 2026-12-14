"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input, Select } from "@/components/ui/form-fields";
import { ModalActions } from "@/components/ui/modal";
import { api } from "@/lib/api/client";
import { formatDecimal } from "@/lib/format";
import { validateMinQuantity } from "@/lib/inventory-rules";
import { inventoryCategoryLabels, toOptions, unitLabels } from "@/lib/labels";
import type {
  CreateInventoryItemInput,
  InventoryCategory,
  InventoryItem,
  InventoryUnit,
  UpdateInventoryItemInput,
} from "@/types/inventory";

interface InventoryItemFormProps {
  item?: InventoryItem;
  onSaved: (item: InventoryItem) => void;
  onCancel: () => void;
  onPendingChange?: (pending: boolean) => void;
}

interface ItemErrors {
  name?: string;
  category?: string;
  unit?: string;
  minQuantity?: string;
}

export function InventoryItemForm({
  item,
  onSaved,
  onCancel,
  onPendingChange,
}: InventoryItemFormProps) {
  const isEditing = item !== undefined;
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState<InventoryCategory | "">(item?.category ?? "");
  const [unit, setUnit] = useState<InventoryUnit | "">(item?.unit ?? "");
  const [minQuantity, setMinQuantity] = useState(item ? formatDecimal(item.minQuantity) : "");
  const [errors, setErrors] = useState<ItemErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: ItemErrors = {};

    const trimmedName = name.trim();
    if (!trimmedName) {
      nextErrors.name = "Ürün adı zorunludur.";
    } else if (trimmedName.length > 100) {
      nextErrors.name = "Ürün adı en fazla 100 karakter olabilir.";
    }

    if (!category) nextErrors.category = "Kategori seçimi zorunludur.";
    if (!unit) nextErrors.unit = "Birim seçimi zorunludur.";

    const minCheck = unit ? validateMinQuantity(minQuantity, unit) : { value: "0" as const };
    if (minCheck.error) {
      nextErrors.minQuantity = minCheck.error;
    }

    if (
      Object.keys(nextErrors).length > 0 ||
      !category ||
      !unit ||
      minCheck.value === undefined
    ) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);
    onPendingChange?.(true);

    try {
      let saved: InventoryItem;
      if (isEditing) {
        const payload: UpdateInventoryItemInput = {
          name: trimmedName,
          category,
          unit,
          minQuantity: minCheck.value,
        };
        saved = await api.patch<InventoryItem>(`/inventory/items/${item.id}`, payload);
      } else {
        const payload: CreateInventoryItemInput = {
          name: trimmedName,
          category,
          unit,
          minQuantity: minCheck.value,
        };
        saved = await api.post<InventoryItem>("/inventory/items", payload);
      }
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
      <p className="rounded-md bg-info-soft px-3 py-2 text-xs text-info">
        {isEditing
          ? "Mevcut stok bakiyesi doğrudan düzenlenemez; yalnızca stok hareketleri ile değişir. Hareketi bulunan ürünlerin birimi değiştirilemez."
          : "Yeni ürünler 0 stok ile oluşturulur. Açılış stoğunu kaydettikten sonra Giriş (IN) stok hareketi ile ekleyebilirsiniz."}
      </p>

      <Input
        label="Ürün adı"
        required
        placeholder="Örn. Süt yemi"
        value={name}
        error={errors.name}
        disabled={isSubmitting}
        onChange={(event) => {
          setName(event.target.value);
          setErrors((prev) => ({ ...prev, name: undefined }));
        }}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Kategori"
          required
          placeholder="Seçin"
          options={toOptions(inventoryCategoryLabels)}
          value={category}
          error={errors.category}
          disabled={isSubmitting}
          onChange={(event) => {
            setCategory(event.target.value as InventoryCategory | "");
            setErrors((prev) => ({ ...prev, category: undefined }));
          }}
        />
        <Select
          label="Birim"
          required
          placeholder="Seçin"
          options={toOptions(unitLabels)}
          value={unit}
          error={errors.unit}
          disabled={isSubmitting}
          onChange={(event) => {
            setUnit(event.target.value as InventoryUnit | "");
            setErrors((prev) => ({ ...prev, unit: undefined, minQuantity: undefined }));
          }}
        />
      </div>

      <Input
        label="Minimum stok miktarı"
        inputMode={unit === "PIECE" ? "numeric" : "decimal"}
        placeholder={unit === "PIECE" ? "Örn. 10" : "Örn. 100 veya 12,5"}
        hint={
          unit === "PIECE"
            ? "Adet biriminde yalnızca tam sayı girilebilir (boş bırakılırsa 0)."
            : "Düşük stok uyarısı eşiği (boş bırakılırsa 0, en fazla 3 ondalık)."
        }
        value={minQuantity}
        error={errors.minQuantity}
        disabled={isSubmitting}
        onChange={(event) => {
          setMinQuantity(event.target.value);
          setErrors((prev) => ({ ...prev, minQuantity: undefined }));
        }}
      />

      <FormError error={submitError} />

      <ModalActions>
        <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {isEditing ? "Değişiklikleri kaydet" : "Ürün ekle"}
        </Button>
      </ModalActions>
    </form>
  );
}
