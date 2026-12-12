"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input, Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useApiQuery } from "@/lib/api/use-api-query";
import { useCurrentUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import {
  animalGenderLabels,
  animalStatusLabels,
  animalTypeLabels,
  toOptions,
} from "@/lib/labels";
import { isManager } from "@/lib/navigation";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { Animal } from "@/types/animals";
import type { Paginated } from "@/types/common";
import { AnimalForm } from "./animal-form";

const columns: Column<Animal>[] = [
  {
    header: "Küpe no",
    cell: (animal) => (
      <Link
        href={`/animals/${animal.id}`}
        className="font-semibold whitespace-nowrap text-brand hover:underline"
      >
        {animal.tagNumber}
      </Link>
    ),
  },
  { header: "Ad", cell: (animal) => animal.name ?? "Adsız" },
  { header: "Tür", cell: (animal) => animalTypeLabels[animal.type] },
  { header: "Cinsiyet", cell: (animal) => animalGenderLabels[animal.gender] },
  { header: "Doğum tarihi", cell: (animal) => formatDate(animal.birthDate) },
  { header: "Durum", cell: (animal) => <StatusBadge {...animalStatusLabels[animal.status]} /> },
];

const NO_FILTERS = { tag: "", type: "", status: "" };

export function AnimalsView() {
  const toast = useToast();
  const canEdit = isManager(useCurrentUser().role);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const tag = useDebouncedValue(filters.tag.trim());
  const { data, error, isLoading, refetch } = useApiQuery<Paginated<Animal>>("/animals", {
    ...filters,
    tag,
    page,
  });

  const bindFilter = (name: keyof typeof NO_FILTERS) => ({
    value: filters[name],
    onChange: (event: { target: { value: string } }) => {
      setFilters({ ...filters, [name]: event.target.value });
      setPage(1);
    },
  });
  const isFiltered = Object.values(filters).some(Boolean);
  const addButton = canEdit && (
    <Button onClick={() => setIsAdding(true)}>
      <Plus aria-hidden className="size-4" />
      Hayvan ekle
    </Button>
  );

  return (
    <>
      <PageHeader title="Hayvanlar" actions={addButton} />
      <div className="grid gap-4 sm:grid-cols-3 lg:max-w-3xl">
        <Input label="Küpe no ara" type="search" {...bindFilter("tag")} />
        <Select
          label="Tür"
          placeholder="Tümü"
          options={toOptions(animalTypeLabels)}
          {...bindFilter("type")}
        />
        <Select
          label="Durum"
          placeholder="Tümü"
          options={toOptions(animalStatusLabels)}
          {...bindFilter("status")}
        />
      </div>
      <DataTable
        caption="Hayvanlar"
        columns={columns}
        rows={data?.items}
        getRowKey={(animal) => animal.id}
        isLoading={isLoading}
        error={error}
        onRetry={refetch}
        empty={
          isFiltered ? (
            <EmptyState
              title="Filtrelere uyan hayvan yok"
              action={
                <Button variant="secondary" size="sm" onClick={() => setFilters(NO_FILTERS)}>
                  Filtreleri temizle
                </Button>
              }
            />
          ) : (
            <EmptyState title="Henüz hayvan kaydı yok" />
          )
        }
      />
      {data && <Pagination {...data} onPageChange={setPage} />}

      <Modal open={isAdding} onClose={() => setIsAdding(false)} title="Hayvan ekle">
        <AnimalForm
          onCancel={() => setIsAdding(false)}
          onSaved={(animal) => {
            setIsAdding(false);
            toast.success(`${animal.tagNumber} eklendi.`);
            refetch();
          }}
        />
      </Modal>
    </>
  );
}
