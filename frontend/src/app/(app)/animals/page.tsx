import type { Metadata } from "next";
import { AnimalsView } from "@/components/animals/animals-view";

export const metadata: Metadata = { title: "Hayvanlar" };

export default function AnimalsPage() {
  return <AnimalsView />;
}
