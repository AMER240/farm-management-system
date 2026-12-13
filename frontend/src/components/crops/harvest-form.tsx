"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input, Textarea } from "@/components/ui/form-fields";
import { ModalActions } from "@/components/ui/modal";
import { api } from "@/lib/api/client";
import {
  HARVEST_QTY_MAX_INTEGER_DIGITS,
  HARVEST_QTY_MAX_SCALE,
  validateHarvestDate,
  validatePositiveDecimal,
} from "@/lib/crop-rules";
import { formatDate, todayUtc } from "@/lib/format";
import type { CreateHarvestInput, Harvest, Planting } from "@/types/crops";

interface HarvestFormProps {
  planting: Planting;
  onSaved: (harvest: Harvest) => void;
  onCancel: () => void;
  onPendingChange?: (pending: boolean) => void;
}

interface HarvestErrors {
  quantity?: string;
  harvestDate?: string;
  notes?: string;
}

export function HarvestForm({
  planting,
  onSaved,
  onCancel,
  onPendingChange,
}: HarvestFormProps) {
  const [quantity, setQuantity] = useState("");
  const [harvestDate, setHarvestDate] = useState(todayUtc());
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<HarvestErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: HarvestErrors = {};

    const qtyCheck = validatePositiveDecimal(quantity, {
      maxScale: HARVEST_QTY_MAX_SCALE,
      maxIntegerDigits: HARVEST_QTY_MAX_INTEGER_DIGITS,
      example: "1250,5",
    });
    if (qtyCheck.error) {
      nextErrors.quantity = qtyCheck.error;
    }

    const dateError = validateHarvestDate(harvestDate, planting.plantingDate, todayUtc());
    if (dateError) {
      nextErrors.harvestDate = dateError;
    }

    const trimmedNotes = notes.trim();
    if (trimmedNotes.length > 1000) {
      nextErrors.notes = "Not en fazla 1000 karakter olabilir.";
    }

    if (Object.keys(nextErrors).length > 0 || !qtyCheck.value) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);
    onPendingChange?.(true);

    try {
      const payload: CreateHarvestInput = {
        quantity: qtyCheck.value,
        harvestDate,
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      };
      const saved = await api.post<Harvest>(`/plantings/${planting.id}/harvests`, payload);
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
      <Input
        label="Miktar (kg)"
        inputMode="decimal"
        required
        placeholder="Örn. 1250,5"
        hint="Ondalık için virgül kullanın (en fazla 3 basamak)."
        value={quantity}
        error={errors.quantity}
        disabled={isSubmitting}
        onChange={(event) => {
          setQuantity(event.target.value);
          setErrors((prev) => ({ ...prev, quantity: undefined }));
        }}
      />

      <Input
        label="Hasat tarihi"
        type="date"
        required
        value={harvestDate}
        error={errors.harvestDate}
        hint={`${formatDate(planting.plantingDate)} ile bugün arasında olmalıdır.`}
        disabled={isSubmitting}
        onChange={(event) => {
          setHarvestDate(event.target.value);
          setErrors((prev) => ({ ...prev, harvestDate: undefined }));
        }}
      />

      <Textarea
        label="Not"
        placeholder="Örn. İlk biçim, nem oranı düşük"
        value={notes}
        error={errors.notes}
        disabled={isSubmitting}
        onChange={(event) => {
          setNotes(event.target.value);
          setErrors((prev) => ({ ...prev, notes: undefined }));
        }}
      />

      <FormError error={submitError} />

      <ModalActions>
        <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          Hasat ekle
        </Button>
      </ModalActions>
    </form>
  );
}
