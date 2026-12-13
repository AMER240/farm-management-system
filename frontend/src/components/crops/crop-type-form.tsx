"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/form-fields";
import { ModalActions } from "@/components/ui/modal";
import { api } from "@/lib/api/client";
import { validateGrowthDays } from "@/lib/crop-rules";
import type { CreateCropTypeInput, CropType, UpdateCropTypeInput } from "@/types/crops";

interface CropTypeFormProps {
  cropType?: CropType;
  onSaved: (cropType: CropType) => void;
  onCancel: () => void;
  onPendingChange?: (pending: boolean) => void;
}

interface CropTypeErrors {
  name?: string;
  expectedGrowthDays?: string;
}

export function CropTypeForm({
  cropType,
  onSaved,
  onCancel,
  onPendingChange,
}: CropTypeFormProps) {
  const isEditing = cropType !== undefined;
  const [name, setName] = useState(cropType?.name ?? "");
  const [expectedGrowthDays, setExpectedGrowthDays] = useState(
    cropType ? String(cropType.expectedGrowthDays) : "",
  );
  const [errors, setErrors] = useState<CropTypeErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: CropTypeErrors = {};

    const trimmedName = name.trim();
    if (!trimmedName) {
      nextErrors.name = "Ürün türü adı zorunludur.";
    } else if (trimmedName.length > 100) {
      nextErrors.name = "Ürün türü adı en fazla 100 karakter olabilir.";
    }

    const daysCheck = validateGrowthDays(expectedGrowthDays);
    if (daysCheck.error) {
      nextErrors.expectedGrowthDays = daysCheck.error;
    }

    if (Object.keys(nextErrors).length > 0 || daysCheck.value === undefined) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);
    onPendingChange?.(true);

    try {
      let saved: CropType;
      if (isEditing) {
        const payload: UpdateCropTypeInput = {
          name: trimmedName,
          expectedGrowthDays: daysCheck.value,
        };
        saved = await api.patch<CropType>(`/crop-types/${cropType.id}`, payload);
      } else {
        const payload: CreateCropTypeInput = {
          name: trimmedName,
          expectedGrowthDays: daysCheck.value,
        };
        saved = await api.post<CropType>("/crop-types", payload);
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
      <Input
        label="Ürün türü adı"
        required
        placeholder="Örn. Buğday"
        value={name}
        error={errors.name}
        disabled={isSubmitting}
        onChange={(event) => {
          setName(event.target.value);
          setErrors((prev) => ({ ...prev, name: undefined }));
        }}
      />
      <Input
        label="Beklenen yetişme süresi (gün)"
        inputMode="numeric"
        required
        placeholder="Örn. 120"
        hint="Pozitif bir tam sayı girin (1–3650 gün)."
        value={expectedGrowthDays}
        error={errors.expectedGrowthDays}
        disabled={isSubmitting}
        onChange={(event) => {
          setExpectedGrowthDays(event.target.value);
          setErrors((prev) => ({ ...prev, expectedGrowthDays: undefined }));
        }}
      />
      {isEditing && (
        <p className="rounded-md bg-info-soft px-3 py-2 text-xs text-info">
          Yetişme süresi değişiklikleri mevcut ekimlerin beklenen hasat tarihlerini etkilemez.
        </p>
      )}
      <FormError error={submitError} />
      <ModalActions>
        <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {isEditing ? "Değişiklikleri kaydet" : "Ürün türü ekle"}
        </Button>
      </ModalActions>
    </form>
  );
}
