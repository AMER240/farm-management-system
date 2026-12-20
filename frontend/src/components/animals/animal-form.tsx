"use client";

import { Input, Select } from "@/components/ui/form-fields";
import { ModalForm } from "@/components/ui/modal-form";
import { getLengthError, getPastDateError, maxLengths } from "@/lib/animal-rules";
import { api } from "@/lib/api/client";
import { todayUtc } from "@/lib/format";
import { animalGenderLabels, animalTypeLabels, toOptions } from "@/lib/labels";
import { useForm, type FormErrors } from "@/lib/use-form";
import type { Animal, AnimalGender, AnimalInput, AnimalType } from "@/types/animals";

type Values = {
  tagNumber: string;
  name: string;
  type: AnimalType | "";
  gender: AnimalGender | "";
  birthDate: string;
};

const typeOptions = toOptions(animalTypeLabels);
const genderOptions = toOptions(animalGenderLabels);

function validate(values: Values): FormErrors<Values> {
  return {
    tagNumber: values.tagNumber.trim()
      ? getLengthError(values.tagNumber, maxLengths.tagNumber)
      : "Küpe numarasını girin.",
    name: getLengthError(values.name, maxLengths.name),
    type: values.type ? undefined : "Tür seçin.",
    gender: values.gender ? undefined : "Cinsiyet seçin.",
    birthDate: getPastDateError(values.birthDate),
  };
}

interface AnimalFormProps {
  /** The animal to edit, or undefined to create one. Status changes have their own dialog. */
  animal?: Animal;
  onSaved: (animal: Animal) => void;
  onCancel: () => void;
}

export function AnimalForm({ animal, onSaved, onCancel }: AnimalFormProps) {
  const { bind, ...form } = useForm<Values>({
    initialValues: {
      tagNumber: animal?.tagNumber ?? "",
      name: animal?.name ?? "",
      type: animal?.type ?? "",
      gender: animal?.gender ?? "",
      birthDate: animal?.birthDate ?? "",
    },
    validate,
    onSubmit: async (values) => {
      const input: AnimalInput = {
        tagNumber: values.tagNumber.trim(),
        name: values.name.trim() || null,
        type: values.type as AnimalType,
        gender: values.gender as AnimalGender,
        birthDate: values.birthDate,
      };
      onSaved(
        animal
          ? await api.patch<Animal>(`/animals/${animal.id}`, input)
          : await api.post<Animal>("/animals", input),
      );
    },
  });

  return (
    <ModalForm
      {...form}
      submitLabel={animal ? "Değişiklikleri kaydet" : "Hayvan ekle"}
      onCancel={onCancel}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Küpe numarası"
          required
          autoComplete="off"
          maxLength={maxLengths.tagNumber}
          hint="Her hayvanda farklı olmalı. Büyük harfle kaydedilir."
          {...bind("tagNumber")}
        />
        <Input
          label="Ad"
          autoComplete="off"
          maxLength={maxLengths.name}
          hint="İsteğe bağlı."
          {...bind("name")}
        />
        <Select label="Tür" required placeholder="Seçin" options={typeOptions} {...bind("type")} />
        <Select
          label="Cinsiyet"
          required
          placeholder="Seçin"
          options={genderOptions}
          {...bind("gender")}
        />
        <Input
          label="Doğum tarihi"
          type="date"
          required
          max={todayUtc()}
          {...bind("birthDate")}
        />
      </div>
    </ModalForm>
  );
}
