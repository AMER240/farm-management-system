import type { Metadata } from "next";
import { FieldsView } from "@/components/crops/fields-view";

export const metadata: Metadata = { title: "Tarlalar" };

export default function FieldsPage() {
  return <FieldsView />;
}
