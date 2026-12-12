import type { Metadata } from "next";
import { AnimalView } from "@/components/animals/animal-view";

export const metadata: Metadata = { title: "Hayvan ayrıntısı" };

export default async function AnimalPage({ params }: PageProps<"/animals/[id]">) {
  const { id } = await params;
  return <AnimalView id={id} />;
}
