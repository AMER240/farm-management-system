"use client";

import { Select } from "@/components/ui/form-fields";
import { ModalForm } from "@/components/ui/modal-form";
import { allowedStatusChanges } from "@/lib/animal-rules";
import { api } from "@/lib/api/client";
import { animalStatusLabels, toOptions } from "@/lib/labels";
import { useForm } from "@/lib/use-form";
import type { Animal, AnimalStatus } from "@/types/animals";

interface StatusFormProps {
  animal: Animal;
  onSaved: (animal: Animal) => void;
  onCancel: () => void;
}

/**
 * A dialog of its own, so that a status never changes by accident while editing
 * other details. The backend decides which changes are allowed.
 */
export function StatusForm({ animal, onSaved, onCancel }: StatusFormProps) {
  const { bind, ...form } = useForm<{ status: AnimalStatus | "" }>({
    initialValues: { status: "" },
    validate: ({ status }) => ({ status: status ? undefined : "Yeni durumu seçin." }),
    onSubmit: async ({ status }) =>
      onSaved(await api.patch<Animal>(`/animals/${animal.id}`, { status })),
  });

  return (
    <ModalForm {...form} submitLabel="Durumu değiştir" onCancel={onCancel}>
      <Select
        label="Yeni durum"
        required
        placeholder="Seçin"
        hint="“Satıldı” ve “Öldü” kalıcıdır: hayvan arşivlenir, sonra değiştirilemez ve yeni kayıt eklenemez."
        options={toOptions(animalStatusLabels).filter(({ value }) =>
          allowedStatusChanges(animal.status).includes(value),
        )}
        {...bind("status")}
      />
    </ModalForm>
  );
}
