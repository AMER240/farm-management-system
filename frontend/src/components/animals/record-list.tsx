"use client";

import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import { archivedFilterLabels, toOptions } from "@/lib/labels";
import type { ArchivedFilter, Paginated } from "@/types/common";

interface AnimalRecord {
  id: string;
  /** Only on archivable records (health records, BE-10). */
  isArchived?: boolean;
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
  /** Short text that tells records apart, for screen readers and the confirmation question. */
  describe: (record: T) => string;
  canEdit: boolean;
  /** Set to explain why no record can be added. Existing ones stay editable. */
  addBlockedReason?: string;
  /**
   * Records are archived and restored instead of deleted, and the list gets an
   * archive filter (docs/api/archiving.md). Otherwise records are deleted.
   */
  archivable?: boolean;
  renderForm: (props: RecordFormProps<T>) => ReactNode;
}

type Dialog<T> =
  | { kind: "add" }
  | { kind: "edit" | "delete" | "archive" | "restore"; record: T };

/** Records of one animal with add, edit and delete or archive. Shared by the health and production tabs. */
export function RecordList<T extends AnimalRecord>({
  recordName,
  path,
  columns,
  describe,
  canEdit,
  addBlockedReason,
  archivable = false,
  renderForm,
}: RecordListProps<T>) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [archived, setArchived] = useState<ArchivedFilter>("false");
  const [dialog, setDialog] = useState<Dialog<T> | null>(null);
  const { data, error, isLoading, refetch } = useApiQuery<Paginated<T>>(path, {
    page,
    archived: archivable ? archived : undefined,
  });
  const lowerName = recordName.toLocaleLowerCase("tr");

  const close = () => setDialog(null);

  function handleSaved(message: string) {
    close();
    toast.success(message);
    refetch();
  }

  /** After a record leaves the current list, step back from a page that would be empty. */
  function leaveRecord(message: string) {
    if (data?.items.length === 1 && page > 1) setPage(page - 1);
    handleSaved(message);
  }

  async function handleDelete(record: T) {
    await api.delete(`${path}/${record.id}`);
    leaveRecord(`${recordName} silindi.`);
  }

  async function handleArchive(record: T) {
    await api.post(`${path}/${record.id}/archive`);
    if (archived === "false") leaveRecord(`${recordName} arşivlendi.`);
    else handleSaved(`${recordName} arşivlendi.`);
  }

  async function handleRestore(record: T) {
    await api.post(`${path}/${record.id}/restore`);
    if (archived === "true") leaveRecord(`${recordName} geri yüklendi.`);
    else handleSaved(`${recordName} geri yüklendi.`);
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
        {!archivable ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Sil: ${describe(record)}`}
            onClick={() => setDialog({ kind: "delete", record })}
          >
            Sil
          </Button>
        ) : record.isArchived ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Geri yükle: ${describe(record)}`}
            onClick={() => setDialog({ kind: "restore", record })}
          >
            Geri yükle
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Arşivle: ${describe(record)}`}
            onClick={() => setDialog({ kind: "archive", record })}
          >
            Arşivle
          </Button>
        )}
      </div>
    ),
  };

  const emptyTitle =
    archivable && archived === "true"
      ? `Arşivlenmiş ${lowerName} yok`
      : `Henüz ${lowerName} yok`;

  return (
    <div className="flex flex-col gap-4">
      {(canEdit || archivable) && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                disabled={Boolean(addBlockedReason)}
                onClick={() => setDialog({ kind: "add" })}
              >
                <Plus aria-hidden className="size-4" />
                {recordName} ekle
              </Button>
              {addBlockedReason && <p className="text-sm text-ink-muted">{addBlockedReason}</p>}
            </div>
          ) : (
            <span />
          )}
          {archivable && (
            <Select
              label="Arşiv durumu"
              className="w-full sm:w-48"
              options={toOptions(archivedFilterLabels)}
              value={archived}
              onChange={(event) => {
                setArchived(event.target.value as ArchivedFilter);
                setPage(1);
              }}
            />
          )}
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
        empty={<EmptyState title={emptyTitle} />}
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
          variant="danger"
          onClose={close}
          onConfirm={() => handleDelete(dialog.record)}
        />
      )}
      {dialog?.kind === "archive" && (
        <ConfirmDialog
          open
          title={`${recordName} arşivlensin mi?`}
          description={`${describe(dialog.record)}. Kayıt silinmez, listeden gizlenir. “Arşivlenenler” filtresinden görüp geri yükleyebilirsiniz.`}
          confirmLabel="Kaydı arşivle"
          onClose={close}
          onConfirm={() => handleArchive(dialog.record)}
        />
      )}
      {dialog?.kind === "restore" && (
        <ConfirmDialog
          open
          title={`${recordName} geri yüklensin mi?`}
          description={`${describe(dialog.record)}. Kayıt yeniden aktif listede görünür.`}
          confirmLabel="Kaydı geri yükle"
          onClose={close}
          onConfirm={() => handleRestore(dialog.record)}
        />
      )}
    </div>
  );
}
