import type { Metadata } from "next";
import { PlantingsView } from "@/components/crops/plantings-view";

export const metadata: Metadata = { title: "Ekimler" };

export default function PlantingsPage() {
  return <PlantingsView />;
}
