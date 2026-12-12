import type { Metadata } from "next";
import { FieldDetailView } from "@/components/crops/field-detail-view";

export const metadata: Metadata = { title: "Tarla ayrıntısı" };

export default async function FieldDetailPage({ params }: PageProps<"/fields/[id]">) {
  const { id } = await params;
  return <FieldDetailView id={id} />;
}
