"use client";

import { Badge } from "@/components/ui/badge";
import type { Column } from "@/components/ui/data-table";
import { Input, Textarea } from "@/components/ui/form-fields";
import { ModalForm } from "@/components/ui/modal-form";
import {
  canReceiveRecords,
  getLengthError,
  getRecordDateError,
  maxLengths,
} from "@/lib/animal-rules";
import { api } from "@/lib/api/client";
import { formatDate, todayUtc } from "@/lib/format";
import { animalStatusLabels } from "@/lib/labels";
import { useForm } from "@/lib/use-form";
import type { Animal, HealthRecord, HealthRecordInput } from "@/types/animals";
import { RecordList, type RecordFormProps } from "./record-list";

const columns: Column<HealthRecord>[] = [
  { header: "Tarih", cell: (record) => formatDate(record.recordDate) },
  {
    header: "Teşhis",
    cell: (record) => (
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{record.diagnosis}</span>
        {record.isArchived && <Badge>Arşivlendi</Badge>}
      </div>
    ),
  },
  { header: "Tedavi", cell: (record) => record.treatment ?? "Belirtilmemiş" },
  { header: "Not", cell: (record) => record.notes },
];

export function HealthRecords({ animal, canEdit }: { animal: Animal; canEdit: boolean }) {
  return (
    <RecordList<HealthRecord>
      recordName="Sağlık kaydı"
      path={`/animals/${animal.id}/health-records`}
      columns={columns}
      describe={(record) => `${record.diagnosis}, ${formatDate(record.recordDate)}`}
      canEdit={canEdit}
      archivable
      addBlockedReason={
        canReceiveRecords(animal)
          ? undefined
          : `Durumu “${animalStatusLabels[animal.status].label}” olan hayvana sağlık kaydı eklenemez.`
      }
      renderForm={(props) => <HealthRecordForm animal={animal} {...props} />}
    />
  );
}

function HealthRecordForm({
  animal,
  record,
  path,
  onSaved,
  onCancel,
}: RecordFormProps<HealthRecord> & { animal: Animal }) {
  const { bind, ...form } = useForm({
    initialValues: {
      recordDate: record?.recordDate ?? todayUtc(),
      diagnosis: record?.diagnosis ?? "",
      treatment: record?.treatment ?? "",
      notes: record?.notes ?? "",
    },
    validate: ({ recordDate, diagnosis, treatment, notes }) => ({
      recordDate: getRecordDateError(recordDate, animal.birthDate),
      diagnosis: diagnosis.trim()
        ? getLengthError(diagnosis, maxLengths.diagnosis)
        : "Teşhisi girin.",
      treatment: getLengthError(treatment, maxLengths.treatment),
      notes: getLengthError(notes, maxLengths.healthNotes),
    }),
    onSubmit: async (values) => {
      const input: HealthRecordInput = {
        recordDate: values.recordDate,
        diagnosis: values.diagnosis.trim(),
        treatment: values.treatment.trim() || null,
        notes: values.notes.trim() || null,
      };
      await (record ? api.patch(`${path}/${record.id}`, input) : api.post(path, input));
      onSaved();
    },
  });

  return (
    <ModalForm {...form} submitLabel="Kaydet" onCancel={onCancel}>
      <Input
        label="Tarih"
        type="date"
        required
        min={animal.birthDate}
        max={todayUtc()}
        {...bind("recordDate")}
      />
      <Input
        label="Teşhis"
        required
        autoComplete="off"
        maxLength={maxLengths.diagnosis}
        {...bind("diagnosis")}
      />
      <Textarea label="Tedavi" maxLength={maxLengths.treatment} {...bind("treatment")} />
      <Textarea label="Not" maxLength={maxLengths.healthNotes} {...bind("notes")} />
    </ModalForm>
  );
}
