"use client";

import type { Column } from "@/components/ui/data-table";
import { Input, Textarea } from "@/components/ui/form-fields";
import { ModalForm } from "@/components/ui/modal-form";
import {
  canReceiveRecords,
  getLengthError,
  getQuantityError,
  getRecordDateError,
  maxLengths,
  productOf,
} from "@/lib/animal-rules";
import { api } from "@/lib/api/client";
import { formatDate, formatDecimal, parseDecimalInput, todayUtc } from "@/lib/format";
import { animalStatusLabels, productTypeLabels, unitLabels } from "@/lib/labels";
import { useForm } from "@/lib/use-form";
import type { Animal, ProductionRecord, ProductionRecordInput } from "@/types/animals";
import { RecordList, type RecordFormProps } from "./record-list";

const formatAmount = ({ quantity, unit }: ProductionRecord) =>
  `${formatDecimal(quantity)} ${unitLabels[unit]}`;

const columns: Column<ProductionRecord>[] = [
  { header: "Tarih", cell: (record) => formatDate(record.recordDate) },
  { header: "Ürün", cell: (record) => productTypeLabels[record.productType] },
  { header: "Miktar", align: "right", cell: formatAmount },
  { header: "Not", cell: (record) => record.notes },
];

export function ProductionRecords({ animal, canEdit }: { animal: Animal; canEdit: boolean }) {
  return (
    <RecordList<ProductionRecord>
      recordName="Üretim kaydı"
      path={`/animals/${animal.id}/production-records`}
      columns={columns}
      describe={(record) => `${formatAmount(record)}, ${formatDate(record.recordDate)}`}
      canEdit={canEdit}
      addBlockedReason={
        canReceiveRecords(animal)
          ? undefined
          : `Durumu “${animalStatusLabels[animal.status].label}” olan hayvana üretim kaydı eklenemez.`
      }
      renderForm={(props) => <ProductionRecordForm animal={animal} {...props} />}
    />
  );
}

function ProductionRecordForm({
  animal,
  record,
  path,
  onSaved,
  onCancel,
}: RecordFormProps<ProductionRecord> & { animal: Animal }) {
  const { productType, unit } = record ?? productOf[animal.type];
  const { bind, ...form } = useForm({
    initialValues: {
      recordDate: record?.recordDate ?? todayUtc(),
      quantity: record ? formatDecimal(record.quantity) : "",
      notes: record?.notes ?? "",
    },
    validate: ({ recordDate, quantity, notes }) => ({
      recordDate: getRecordDateError(recordDate, animal.birthDate),
      quantity: getQuantityError(quantity, unit),
      notes: getLengthError(notes, maxLengths.productionNotes),
    }),
    onSubmit: async (values) => {
      const input: ProductionRecordInput = {
        productType,
        unit,
        recordDate: values.recordDate,
        quantity: parseDecimalInput(values.quantity)!, // Checked by validate.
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
        label={`${productTypeLabels[productType]} miktarı (${unitLabels[unit]})`}
        required
        inputMode={unit === "PIECE" ? "numeric" : "decimal"}
        autoComplete="off"
        {...bind("quantity")}
      />
      <Textarea label="Not" maxLength={maxLengths.productionNotes} {...bind("notes")} />
    </ModalForm>
  );
}
