"use client";

import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import type { Paginated } from "@/types/common";

interface AnimalRecord {
  id: string;
}

export interface RecordFormProps<T> {
  /** The record to edit, or undefined to create one. */
  record?: T;
  /** Endpoint of the list; a record is at `${path}/${record.id}`. */
  path: string;
  onSaved: () => void;
  onCancel: () => void;
}

interface RecordListProps<T> {
  /** e.g. "Sağlık kaydı"; used in headings, buttons and messages. */
  recordName: string;
  path: string;
  columns: Column<T>[];
  /** Short text that tells records apart, for screen readers and the delete question. */
  describe: (record: T) => string;
  canEdit: boolean;
  /** Set to explain why no record can be added. Existing ones stay editable. */
  addBlockedReason?: string;
  renderForm: (props: RecordFormProps<T>) => ReactNode;
}

type Dialog<T> = { kind: "add" } | { kind: "edit" | "delete"; record: T };

/** Records of one animal with add, edit and delete. Shared by the health and production tabs. */
export function RecordList<T extends AnimalRecord>({
  recordName,
  path,
  columns,
  describe,
  canEdit,
  addBlockedReason,
  renderForm,
}: RecordListProps<T>) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog<T> | null>(null);
  const { data, error, isLoading, refetch } = useApiQuery<Paginated<T>>(path, { page });

  const close = () => setDialog(null);

  function handleSaved(message: string) {
    close();
    toast.success(message);
    refetch();
  }

  async function handleDelete(record: T) {
    await api.delete(`${path}/${record.id}`);
    // Deleting the only record of the last page would leave an empty page.
    if (data?.items.length === 1 && page > 1) setPage(page - 1);
    handleSaved(`${recordName} silindi.`);
  }

  const actions: Column<T> = {
    header: "İşlemler",
    cell: (record) => (
      <div className="-my-1.5 -ml-3 flex">
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Düzenle: ${describe(record)}`}
          onClick={() => setDialog({ kind: "edit", record })}
        >
          Düzenle
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Sil: ${describe(record)}`}
          onClick={() => setDialog({ kind: "delete", record })}
        >
          Sil
        </Button>
      </div>
    ),
  };

  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={Boolean(addBlockedReason)} onClick={() => setDialog({ kind: "add" })}>
            <Plus aria-hidden className="size-4" />
            {recordName} ekle
          </Button>
          {addBlockedReason && <p className="text-sm text-ink-muted">{addBlockedReason}</p>}
        </div>
      )}
      <DataTable
        caption={`${recordName} listesi`}
        columns={canEdit ? [...columns, actions] : columns}
        rows={data?.items}
        getRowKey={(record) => record.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={<EmptyState title={`Henüz ${recordName.toLocaleLowerCase("tr")} yok`} />}
      />
      {data && <Pagination {...data} onPageChange={setPage} />}

      <Modal open={dialog?.kind === "add"} onClose={close} title={`${recordName} ekle`}>
        {renderForm({
          path,
          onCancel: close,
          onSaved: () => handleSaved(`${recordName} eklendi.`),
        })}
      </Modal>
      {dialog?.kind === "edit" && (
        <Modal open onClose={close} title={`${recordName}: düzenle`}>
          {renderForm({
            record: dialog.record,
            path,
            onCancel: close,
            onSaved: () => handleSaved(`${recordName} güncellendi.`),
          })}
        </Modal>
      )}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          open
          title={`${recordName} silinsin mi?`}
          description={`${describe(dialog.record)}. Bu işlem geri alınamaz.`}
          confirmLabel="Kaydı sil"
          onClose={close}
          onConfirm={() => handleDelete(dialog.record)}
        />
      )}
    </div>
  );
}
