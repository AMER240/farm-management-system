import type { Metadata } from "next";
import { PlantingDetailView } from "@/components/crops/planting-detail-view";

export const metadata: Metadata = { title: "Ekim ayrıntısı" };

export default async function PlantingDetailPage({ params }: PageProps<"/plantings/[id]">) {
  const { id } = await params;
  return <PlantingDetailView id={id} />;
}
