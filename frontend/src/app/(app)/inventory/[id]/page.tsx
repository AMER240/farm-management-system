import type { Metadata } from "next";
import { InventoryItemDetailView } from "@/components/inventory/inventory-item-detail-view";

export const metadata: Metadata = { title: "Ürün ayrıntısı" };

export default async function InventoryItemDetailPage({
  params,
}: PageProps<"/inventory/[id]">) {
  const { id } = await params;
  return <InventoryItemDetailView id={id} />;
}
