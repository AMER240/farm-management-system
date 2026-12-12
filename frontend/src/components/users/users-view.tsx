"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import { useCurrentUser, useSession } from "@/lib/auth/session";
import { roleLabels } from "@/lib/labels";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { Paginated } from "@/types/common";
import type { User } from "@/types/users";
import { UserForm } from "./user-form";

type Dialog = { kind: "create" } | { kind: "edit" | "deactivate" | "activate"; user: User };

export function UsersView() {
  const toast = useToast();
  const currentUser = useCurrentUser();
  const { refreshUser } = useSession();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { data, error, isLoading, refetch } = useApiQuery<Paginated<User>>("/users", {
    search: useDebouncedValue(search.trim()),
    page,
  });

  const close = () => setDialog(null);

  function handleSaved(user: User, message: string) {
    close();
    toast.success(message);
    refetch();
    // Name and role in the header, menu and page access follow the own account.
    // If this fails, the old name stays until the next login.
    if (user.id === currentUser.id) refreshUser().catch(() => {});
  }

  async function setActive(user: User, active: boolean) {
    await api.patch<User>(`/users/${user.id}`, { active });
    handleSaved(user, active ? `${user.name} etkinleştirildi.` : `${user.name} pasifleştirildi.`);
  }

  const columns: Column<User>[] = [
    {
      header: "Ad",
      cell: (user) => (
        <span className="font-medium">
          {user.name}
          {user.id === currentUser.id && (
            <span className="font-normal text-ink-muted"> (siz)</span>
          )}
        </span>
      ),
    },
    { header: "E-posta", cell: (user) => user.email },
    { header: "Rol", cell: (user) => roleLabels[user.role] },
    {
      header: "Durum",
      cell: (user) =>
        user.active ? <Badge tone="success">Aktif</Badge> : <Badge>Pasif</Badge>,
    },
    {
      header: "İşlemler",
      cell: (user) => (
        <div className="-my-1.5 -ml-3 flex">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Düzenle: ${user.name}`}
            onClick={() => setDialog({ kind: "edit", user })}
          >
            Düzenle
          </Button>
          {/* Deactivating yourself would end your own session at once. */}
          {user.id !== currentUser.id && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`${user.active ? "Pasifleştir" : "Etkinleştir"}: ${user.name}`}
              onClick={() => setDialog({ kind: user.active ? "deactivate" : "activate", user })}
            >
              {user.active ? "Pasifleştir" : "Etkinleştir"}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Kullanıcılar"
        actions={
          <Button onClick={() => setDialog({ kind: "create" })}>
            <Plus aria-hidden className="size-4" />
            Kullanıcı ekle
          </Button>
        }
      />
      <Input
        label="Ad veya e-posta ara"
        type="search"
        className="sm:max-w-xs"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }}
      />
      <DataTable
        caption="Kullanıcılar"
        columns={columns}
        rows={data?.items}
        getRowKey={(user) => user.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={<EmptyState title="Aramanızla eşleşen kullanıcı yok" />}
      />
      {data && <Pagination {...data} onPageChange={setPage} />}

      <Modal open={dialog?.kind === "create"} onClose={close} title="Kullanıcı ekle">
        <UserForm
          onCancel={close}
          onSaved={(user) => handleSaved(user, `${user.name} eklendi.`)}
        />
      </Modal>
      {dialog?.kind === "edit" && (
        <Modal open onClose={close} title="Kullanıcıyı düzenle">
          <UserForm
            user={dialog.user}
            onCancel={close}
            onSaved={(user) => handleSaved(user, `${user.name} güncellendi.`)}
          />
        </Modal>
      )}
      {dialog?.kind === "deactivate" && (
        <ConfirmDialog
          open
          title={`${dialog.user.name} pasifleştirilsin mi?`}
          description="Kullanıcının açık oturumu kapanır ve yeniden giriş yapamaz. Kayıtları silinmez, hesabı sonra etkinleştirebilirsiniz."
          confirmLabel="Pasifleştir"
          onClose={close}
          onConfirm={() => setActive(dialog.user, false)}
        />
      )}
      {dialog?.kind === "activate" && (
        <ConfirmDialog
          open
          variant="primary"
          title={`${dialog.user.name} etkinleştirilsin mi?`}
          description="Kullanıcı mevcut şifresiyle yeniden giriş yapabilir."
          confirmLabel="Etkinleştir"
          onClose={close}
          onConfirm={() => setActive(dialog.user, true)}
        />
      )}
    </>
  );
}
