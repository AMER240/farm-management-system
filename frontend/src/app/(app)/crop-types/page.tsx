import type { Metadata } from "next";
import { CropTypesView } from "@/components/crops/crop-types-view";

export const metadata: Metadata = { title: "Ürün türleri" };

export default function CropTypesPage() {
  return <CropTypesView />;
}
