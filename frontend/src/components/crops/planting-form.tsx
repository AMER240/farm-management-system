"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { ModalActions } from "@/components/ui/modal";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import {
  allowedPlantingStatusOptions,
  isActivePlantingStatus,
  validateExpectedHarvestDate,
} from "@/lib/crop-rules";
import { addDaysUtc, formatDate, todayUtc } from "@/lib/format";
import { plantingStatusLabels } from "@/lib/labels";
import type { Paginated } from "@/types/common";
import type {
  CreatePlantingInput,
  CropType,
  Field,
  Planting,
  PlantingStatus,
  UpdatePlantingInput,
} from "@/types/crops";

interface PlantingCreateFormProps {
  /** Pre-selected field when opened from a field detail page. */
  lockedField?: { id: string; name: string };
  onSaved: (planting: Planting) => void;
  onCancel: () => void;
  onPendingChange?: (pending: boolean) => void;
}

interface CreateErrors {
  fieldId?: string;
  cropTypeId?: string;
  plantingDate?: string;
  expectedHarvestDate?: string;
  notes?: string;
}

export function PlantingCreateForm({
  lockedField,
  onSaved,
  onCancel,
  onPendingChange,
}: PlantingCreateFormProps) {
  const fieldsQuery = useApiQuery<Paginated<Field>>(lockedField ? null : "/fields", { limit: 100 });
  const cropTypesQuery = useApiQuery<Paginated<CropType>>("/crop-types", { limit: 100 });

  const [fieldId, setFieldId] = useState(lockedField?.id ?? "");
  const [cropTypeId, setCropTypeId] = useState("");
  const [plantingDate, setPlantingDate] = useState(todayUtc());
  const [expectedHarvestDate, setExpectedHarvestDate] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<CreateErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const cropTypes = cropTypesQuery.data?.items ?? [];
  const fields = fieldsQuery.data?.items ?? [];
  const selectedCropType = cropTypes.find((c) => c.id === cropTypeId);

  const computedExpectedDate =
    selectedCropType && plantingDate
      ? addDaysUtc(plantingDate, selectedCropType.expectedGrowthDays)
      : null;

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: CreateErrors = {};

    if (!fieldId) nextErrors.fieldId = "Tarla seçimi zorunludur.";
    if (!cropTypeId) nextErrors.cropTypeId = "Ürün türü seçimi zorunludur.";
    if (!plantingDate) nextErrors.plantingDate = "Ekim tarihi zorunludur.";

    const expectedError = validateExpectedHarvestDate(plantingDate, expectedHarvestDate);
    if (expectedError) nextErrors.expectedHarvestDate = expectedError;

    const trimmedNotes = notes.trim();
    if (trimmedNotes.length > 1000) {
      nextErrors.notes = "Not en fazla 1000 karakter olabilir.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);
    onPendingChange?.(true);

    try {
      const payload: CreatePlantingInput = {
        fieldId,
        cropTypeId,
        plantingDate,
        ...(expectedHarvestDate ? { expectedHarvestDate } : {}),
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      };
      const saved = await api.post<Planting>("/plantings", payload);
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
      {lockedField ? (
        <Input label="Tarla" value={lockedField.name} disabled />
      ) : (
        <Select
          label="Tarla"
          required
          placeholder={fieldsQuery.isLoading ? "Tarlalar yükleniyor..." : "Tarla seçin"}
          options={fields.map((field) => ({ value: field.id, label: field.name }))}
          value={fieldId}
          error={errors.fieldId}
          disabled={isSubmitting || fieldsQuery.isLoading}
          onChange={(event) => {
            setFieldId(event.target.value);
            setErrors((prev) => ({ ...prev, fieldId: undefined }));
          }}
        />
      )}

      <Select
        label="Ürün türü"
        required
        placeholder={cropTypesQuery.isLoading ? "Ürün türleri yükleniyor..." : "Ürün türü seçin"}
        options={cropTypes.map((crop) => ({
          value: crop.id,
          label: `${crop.name} (${crop.expectedGrowthDays} gün)`,
        }))}
        value={cropTypeId}
        error={errors.cropTypeId}
        disabled={isSubmitting || cropTypesQuery.isLoading}
        onChange={(event) => {
          setCropTypeId(event.target.value);
          setErrors((prev) => ({ ...prev, cropTypeId: undefined }));
        }}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Ekim tarihi"
          type="date"
          required
          value={plantingDate}
          error={errors.plantingDate}
          disabled={isSubmitting}
          onChange={(event) => {
            setPlantingDate(event.target.value);
            setErrors((prev) => ({
              ...prev,
              plantingDate: undefined,
              expectedHarvestDate: undefined,
            }));
          }}
        />
        <Input
          label="Beklenen hasat tarihi"
          type="date"
          value={expectedHarvestDate}
          error={errors.expectedHarvestDate}
          hint={
            computedExpectedDate
              ? `Boş bırakılırsa ${formatDate(computedExpectedDate)} olarak hesaplanır.`
              : "Boş bırakılırsa yetişme süresine göre hesaplanır."
          }
          disabled={isSubmitting}
          onChange={(event) => {
            setExpectedHarvestDate(event.target.value);
            setErrors((prev) => ({ ...prev, expectedHarvestDate: undefined }));
          }}
        />
      </div>

      <Textarea
        label="Not"
        placeholder="Örn. Sertifikalı tohum kullanıldı"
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
          Ekim oluştur
        </Button>
      </ModalActions>
    </form>
  );
}

interface PlantingEditFormProps {
  planting: Planting;
  onSaved: (planting: Planting) => void;
  onCancel: () => void;
  onPendingChange?: (pending: boolean) => void;
}

interface EditErrors {
  plantingDate?: string;
  expectedHarvestDate?: string;
  notes?: string;
}

export function PlantingEditForm({
  planting,
  onSaved,
  onCancel,
  onPendingChange,
}: PlantingEditFormProps) {
  const isEditable = isActivePlantingStatus(planting.status);
  const [plantingDate, setPlantingDate] = useState(planting.plantingDate);
  const [expectedHarvestDate, setExpectedHarvestDate] = useState(planting.expectedHarvestDate);
  const [status, setStatus] = useState<PlantingStatus>(planting.status);
  const [notes, setNotes] = useState(planting.notes ?? "");
  const [errors, setErrors] = useState<EditErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const statusOptions = allowedPlantingStatusOptions(planting.status).map((value) => ({
    value,
    label: plantingStatusLabels[value].label,
  }));

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: EditErrors = {};

    if (isEditable) {
      if (!plantingDate) nextErrors.plantingDate = "Ekim tarihi zorunludur.";
      if (!expectedHarvestDate) {
        nextErrors.expectedHarvestDate = "Beklenen hasat tarihi zorunludur.";
      } else {
        const expectedError = validateExpectedHarvestDate(plantingDate, expectedHarvestDate);
        if (expectedError) nextErrors.expectedHarvestDate = expectedError;
      }
    }

    const trimmedNotes = notes.trim();
    if (trimmedNotes.length > 1000) {
      nextErrors.notes = "Not en fazla 1000 karakter olabilir.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);
    onPendingChange?.(true);

    try {
      const payload: UpdatePlantingInput = isEditable
        ? {
            plantingDate,
            expectedHarvestDate,
            status,
            notes: trimmedNotes || null,
          }
        : {
            notes: trimmedNotes || null,
          };
      const saved = await api.patch<Planting>(`/plantings/${planting.id}`, payload);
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
      {!isEditable && (
        <p className="rounded-md bg-info-soft px-3 py-2 text-sm text-info">
          Bu ekim kapandığı için yalnızca not alanı güncellenebilir.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Ekim tarihi"
          type="date"
          required={isEditable}
          value={plantingDate}
          error={errors.plantingDate}
          disabled={isSubmitting || !isEditable}
          onChange={(event) => {
            setPlantingDate(event.target.value);
            setErrors((prev) => ({
              ...prev,
              plantingDate: undefined,
              expectedHarvestDate: undefined,
            }));
          }}
        />
        <Input
          label="Beklenen hasat tarihi"
          type="date"
          required={isEditable}
          value={expectedHarvestDate}
          error={errors.expectedHarvestDate}
          disabled={isSubmitting || !isEditable}
          onChange={(event) => {
            setExpectedHarvestDate(event.target.value);
            setErrors((prev) => ({ ...prev, expectedHarvestDate: undefined }));
          }}
        />
      </div>

      <Select
        label="Durum"
        options={statusOptions}
        value={status}
        hint={
          isEditable
            ? "Hasat edildi durumu ilk hasat kaydı eklendiğinde otomatik olarak atanır."
            : undefined
        }
        disabled={isSubmitting || !isEditable}
        onChange={(event) => setStatus(event.target.value as PlantingStatus)}
      />

      <Textarea
        label="Not"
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
          Değişiklikleri kaydet
        </Button>
      </ModalActions>
    </form>
  );
}
