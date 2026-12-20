"use client";

import { Plus } from "lucide-react";
import { useState, type ReactNode, type SubmitEvent } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { Modal, ModalActions } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/errors";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate, formatDecimal, parseDecimalInput } from "@/lib/format";
import { inventoryCategoryLabels, plantingStatusLabels, toOptions } from "@/lib/labels";
import type { Paginated } from "@/types/common";
import type { Field } from "@/types/crops";

const fieldColumns: Column<Field>[] = [
  { header: "Tarla", cell: (field) => <span className="font-medium">{field.name}</span> },
  { header: "Konum", cell: (field) => field.location ?? "Belirtilmemiş" },
  { header: "Alan (ha)", align: "right", cell: (field) => formatDecimal(field.area) },
  {
    header: "Durum",
    cell: ({ activePlanting }) =>
      activePlanting ? (
        <StatusBadge {...plantingStatusLabels[activePlanting.status]} />
      ) : (
        <Badge>Boş</Badge>
      ),
  },
  {
    header: "Beklenen hasat",
    cell: ({ activePlanting }) =>
      activePlanting ? formatDate(activePlanting.expectedHarvestDate) : "Yok",
  },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const panel = "rounded-lg border border-line bg-surface";

export function UiKit() {
  return (
    <>
      <PageHeader
        title="Bileşenler"
        description="Geliştiriciler için ortak bileşenler ve kullanım örnekleri. Yalnızca geliştirme ortamında açılır."
      />
      <FieldList />
      <Section title="Düğmeler ve rozetler">
        <div className={`${panel} flex flex-wrap items-center gap-3 p-4`}>
          <Button>Kaydet</Button>
          <Button variant="secondary">Vazgeç</Button>
          <Button variant="ghost">Ayrıntılar</Button>
          <Button variant="danger">Kaydı sil</Button>
          <Button isLoading>Kaydediliyor</Button>
          <Button disabled>Kapalı</Button>
          {Object.values(plantingStatusLabels).map((status) => (
            <StatusBadge key={status.label} {...status} />
          ))}
          <Badge tone="warning">Stok düşük</Badge>
          <Badge tone="danger">Gecikmiş</Badge>
        </div>
      </Section>
      <Section title="Form alanları">
        <div className={`${panel} grid gap-4 p-4 sm:grid-cols-2`}>
          <Input label="Ad" required placeholder="Örn. Süt yemi" />
          <Select
            label="Kategori"
            placeholder="Seçin"
            options={toOptions(inventoryCategoryLabels)}
          />
          <Input label="En az miktar" inputMode="decimal" hint="Ondalık için virgül kullanın." />
          <Input label="Hasat tarihi" type="date" error="Tarih bugünden sonra olamaz." />
          <Textarea label="Not" className="sm:col-span-2" />
        </div>
      </Section>
      <DialogsAndToasts />
      <Section title="Yükleniyor, boş ve hata durumları">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className={`${panel} flex flex-col gap-3 p-4`}>
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
          <div className={panel}>
            <EmptyState
              title="Henüz tarla yok"
              description="İlk tarlayı ekleyerek başlayın."
              action={<Button size="sm">Tarla ekle</Button>}
            />
          </div>
          <div className={panel}>
            <ErrorState error={new ApiError(403)} onRetry={() => {}} />
          </div>
        </div>
      </Section>
    </>
  );
}

const PAGE_SIZE = 5;

/** The pattern for list pages: filter, table, pagination. */
function FieldList() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useApiQuery<Paginated<Field>>("/fields", {
    search,
    page,
    limit: PAGE_SIZE,
  });

  return (
    <Section title="Liste sayfası">
      <Input
        label="Tarla ara"
        type="search"
        className="sm:max-w-xs"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }}
      />
      <DataTable
        caption="Tarlalar"
        columns={fieldColumns}
        rows={data?.items}
        getRowKey={(field) => field.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={<EmptyState title="Aramanızla eşleşen tarla yok" />}
      />
      {data && <Pagination {...data} onPageChange={setPage} />}
    </Section>
  );
}

function DialogsAndToasts() {
  const toast = useToast();
  const [openDialog, setOpenDialog] = useState<"form" | "confirm" | null>(null);
  const close = () => setOpenDialog(null);

  return (
    <Section title="Pencereler ve bildirimler">
      <div className={`${panel} flex flex-wrap gap-3 p-4`}>
        <Button onClick={() => setOpenDialog("form")}>
          <Plus aria-hidden className="size-4" />
          Stok girişi
        </Button>
        <Button variant="danger" onClick={() => setOpenDialog("confirm")}>
          Kaydı sil
        </Button>
        <Button variant="secondary" onClick={() => toast.success("Kayıt güncellendi.")}>
          Başarı bildirimi
        </Button>
        <Button variant="secondary" onClick={() => toast.error("Kayıt güncellenemedi.")}>
          Hata bildirimi
        </Button>
      </div>

      <Modal open={openDialog === "form"} onClose={close} title="Stok girişi">
        <QuantityForm
          onCancel={close}
          onSave={(quantity) => {
            close();
            toast.success(`${formatDecimal(quantity)} kg stok eklendi.`);
          }}
        />
      </Modal>

      <ConfirmDialog
        open={openDialog === "confirm"}
        title="Sağlık kaydı silinsin mi?"
        description="Bu işlem geri alınamaz."
        confirmLabel="Kaydı sil"
        onClose={close}
        onConfirm={async () => {
          await new Promise((resolve) => setTimeout(resolve, 600));
          throw new ApiError(409); // Shows how a failed request looks.
        }}
      />
    </Section>
  );
}

interface QuantityFormProps {
  onSave: (quantity: string) => void;
  onCancel: () => void;
}

function QuantityForm({ onSave, onCancel }: QuantityFormProps) {
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState<string>();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseDecimalInput(quantity);
    if (parsed === null) {
      setError("Geçerli bir miktar girin, örneğin 12,5.");
      return;
    }
    onSave(parsed);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Input
        label="Miktar (kg)"
        inputMode="decimal"
        required
        value={quantity}
        error={error}
        onChange={(event) => {
          setQuantity(event.target.value);
          setError(undefined);
        }}
      />
      <ModalActions>
        <Button variant="secondary" onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit">Stok ekle</Button>
      </ModalActions>
    </form>
  );
}
