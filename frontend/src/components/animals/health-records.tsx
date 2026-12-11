"use client";

import type { Column } from "@/components/ui/data-table";
import { Input, Textarea } from "@/components/ui/form-fields";
import { ModalForm } from "@/components/ui/modal-form";
import { getPastDateError } from "@/lib/animal-rules";
import { api } from "@/lib/api/client";
import { formatDate, todayUtc } from "@/lib/format";
import { useForm } from "@/lib/use-form";
import type { Animal, HealthRecord, HealthRecordInput } from "@/types/animals";
import { RecordList, type RecordFormProps } from "./record-list";

const columns: Column<HealthRecord>[] = [
  { header: "Tarih", cell: (record) => formatDate(record.recordDate) },
  { header: "Teşhis", cell: (record) => <span className="font-medium">{record.diagnosis}</span> },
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
      renderForm={(props) => <HealthRecordForm {...props} />}
    />
  );
}

function HealthRecordForm({ record, path, onSaved, onCancel }: RecordFormProps<HealthRecord>) {
  const { bind, ...form } = useForm({
    initialValues: {
      recordDate: record?.recordDate ?? todayUtc(),
      diagnosis: record?.diagnosis ?? "",
      treatment: record?.treatment ?? "",
      notes: record?.notes ?? "",
    },
    validate: ({ recordDate, diagnosis }) => ({
      recordDate: getPastDateError(recordDate),
      diagnosis: diagnosis.trim() ? undefined : "Teşhisi girin.",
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
      <Input label="Tarih" type="date" required max={todayUtc()} {...bind("recordDate")} />
      <Input label="Teşhis" required autoComplete="off" {...bind("diagnosis")} />
      <Textarea label="Tedavi" {...bind("treatment")} />
      <Textarea label="Not" {...bind("notes")} />
    </ModalForm>
  );
}
