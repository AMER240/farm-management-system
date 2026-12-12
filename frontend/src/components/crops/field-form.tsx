"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/form-fields";
import { ModalActions } from "@/components/ui/modal";
import { api } from "@/lib/api/client";
import {
  FIELD_AREA_MAX_INTEGER_DIGITS,
  FIELD_AREA_MAX_SCALE,
  validatePositiveDecimal,
} from "@/lib/crop-rules";
import { formatDecimal } from "@/lib/format";
import type { CreateFieldInput, Field, UpdateFieldInput } from "@/types/crops";

interface FieldFormProps {
  field?: Field;
  onSaved: (field: Field) => void;
  onCancel: () => void;
  onPendingChange?: (pending: boolean) => void;
}

interface FieldErrors {
  name?: string;
  area?: string;
  location?: string;
}

export function FieldForm({ field, onSaved, onCancel, onPendingChange }: FieldFormProps) {
  const isEditing = field !== undefined;
  const [name, setName] = useState(field?.name ?? "");
  const [area, setArea] = useState(field ? formatDecimal(field.area) : "");
  const [location, setLocation] = useState(field?.location ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FieldErrors = {};

    const trimmedName = name.trim();
    if (!trimmedName) {
      nextErrors.name = "Tarla adı zorunludur.";
    } else if (trimmedName.length > 100) {
      nextErrors.name = "Tarla adı en fazla 100 karakter olabilir.";
    }

    const areaCheck = validatePositiveDecimal(area, {
      maxScale: FIELD_AREA_MAX_SCALE,
      maxIntegerDigits: FIELD_AREA_MAX_INTEGER_DIGITS,
      example: "12,5",
    });
    if (areaCheck.error) {
      nextErrors.area = areaCheck.error;
    }

    const trimmedLocation = location.trim();
    if (trimmedLocation.length > 255) {
      nextErrors.location = "Konum en fazla 255 karakter olabilir.";
    }

    if (Object.keys(nextErrors).length > 0 || !areaCheck.value) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);
    onPendingChange?.(true);

    try {
      let saved: Field;
      if (isEditing) {
        const payload: UpdateFieldInput = {
          name: trimmedName,
          area: areaCheck.value,
          location: trimmedLocation,
        };
        saved = await api.patch<Field>(`/fields/${field.id}`, payload);
      } else {
        const payload: CreateFieldInput = {
          name: trimmedName,
          area: areaCheck.value,
          ...(trimmedLocation ? { location: trimmedLocation } : {}),
        };
        saved = await api.post<Field>("/fields", payload);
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
        label="Tarla adı"
        required
        placeholder="Örn. Kuzey Tarla"
        value={name}
        error={errors.name}
        disabled={isSubmitting}
        onChange={(event) => {
          setName(event.target.value);
          setErrors((prev) => ({ ...prev, name: undefined }));
        }}
      />
      <Input
        label="Alan (hektar)"
        inputMode="decimal"
        required
        placeholder="Örn. 12,5"
        hint="Ondalık için virgül kullanın (en fazla 2 basamak)."
        value={area}
        error={errors.area}
        disabled={isSubmitting}
        onChange={(event) => {
          setArea(event.target.value);
          setErrors((prev) => ({ ...prev, area: undefined }));
        }}
      />
      <Input
        label="Konum"
        placeholder="Örn. Ahırın arkası"
        value={location}
        error={errors.location}
        disabled={isSubmitting}
        onChange={(event) => {
          setLocation(event.target.value);
          setErrors((prev) => ({ ...prev, location: undefined }));
        }}
      />
      <FormError error={submitError} />
      <ModalActions>
        <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {isEditing ? "Değişiklikleri kaydet" : "Tarla ekle"}
        </Button>
      </ModalActions>
    </form>
  );
}
