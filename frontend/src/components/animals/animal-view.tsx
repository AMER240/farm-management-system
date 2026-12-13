"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useApiQuery } from "@/lib/api/use-api-query";
import { useCurrentUser } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { animalGenderLabels, animalStatusLabels, animalTypeLabels } from "@/lib/labels";
import { isManager } from "@/lib/navigation";
import type { Animal } from "@/types/animals";
import { AnimalForm } from "./animal-form";
import { HealthRecords } from "./health-records";
import { ProductionRecords } from "./production-records";
import { StatusForm } from "./status-form";

export function AnimalView({ id }: { id: string }) {
  const toast = useToast();
  const canEdit = isManager(useCurrentUser().role);
  const [dialog, setDialog] = useState<"edit" | "status" | null>(null);
  const {
    data: animal,
    error,
    refetch,
  } = useApiQuery<Animal>(`/animals/${encodeURIComponent(id)}`);

  const close = () => setDialog(null);

  function handleSaved(message: string) {
    close();
    toast.success(message);
    refetch();
  }

  const backLink = (
    <Link
      href="/animals"
      className="flex w-fit items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Hayvanlar
    </Link>
  );

  if (error) {
    return (
      <>
        {backLink}
        <ErrorState error={error} onRetry={refetch} />
      </>
    );
  }
  if (!animal) {
    return (
      <>
        {backLink}
        <div role="status" aria-label="Yükleniyor" className="flex flex-col gap-4">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-48 rounded-lg" />
        </div>
      </>
    );
  }

  return (
    <>
      {backLink}
      <PageHeader
        title={animal.name ? `${animal.name} (${animal.tagNumber})` : animal.tagNumber}
        description={
          animal.isArchived
            ? `Bu hayvan “${animalStatusLabels[animal.status].label}” olarak arşivlendi. Bilgileri ve durumu artık değiştirilemez.`
            : undefined
        }
        actions={
          canEdit &&
          !animal.isArchived && (
            <>
              <Button variant="secondary" onClick={() => setDialog("status")}>
                Durumu değiştir
              </Button>
              <Button variant="secondary" onClick={() => setDialog("edit")}>
                Düzenle
              </Button>
            </>
          )
        }
      />
      <Tabs
        label="Hayvan bilgileri"
        tabs={[
          { label: "Genel", content: <Overview animal={animal} /> },
          { label: "Sağlık", content: <HealthRecords animal={animal} canEdit={canEdit} /> },
          { label: "Üretim", content: <ProductionRecords animal={animal} canEdit={canEdit} /> },
        ]}
      />

      <Modal open={dialog === "edit"} onClose={close} title="Hayvanı düzenle">
        <AnimalForm
          animal={animal}
          onCancel={close}
          onSaved={(saved) => handleSaved(`${saved.tagNumber} güncellendi.`)}
        />
      </Modal>
      <Modal
        open={dialog === "status"}
        onClose={close}
        title="Durumu değiştir"
        description={`${animal.tagNumber} şu anda “${animalStatusLabels[animal.status].label}” durumunda.`}
      >
        <StatusForm
          animal={animal}
          onCancel={close}
          onSaved={(saved) =>
            handleSaved(`Durum “${animalStatusLabels[saved.status].label}” olarak değiştirildi.`)
          }
        />
      </Modal>
    </>
  );
}

function Overview({ animal }: { animal: Animal }) {
  const rows: [label: string, value: ReactNode][] = [
    ["Küpe numarası", animal.tagNumber],
    ["Ad", animal.name ?? "Adsız"],
    ["Tür", animalTypeLabels[animal.type]],
    ["Cinsiyet", animalGenderLabels[animal.gender]],
    ["Doğum tarihi", formatDate(animal.birthDate)],
    ["Durum", <StatusBadge key="status" {...animalStatusLabels[animal.status]} />],
    ["Son güncelleme", formatDateTime(animal.updatedAt)],
  ];
  return (
    <dl className="grid gap-x-8 gap-y-5 rounded-lg border border-line bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-col items-start gap-1">
          <dt className="text-sm text-ink-muted">{label}</dt>
          <dd className="font-medium wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
