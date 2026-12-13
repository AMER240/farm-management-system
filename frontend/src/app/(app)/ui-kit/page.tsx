import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UiKit } from "./ui-kit";

export const metadata: Metadata = { title: "Bileşenler" };

/** Reference for developers. Not linked in the menu and a 404 in production. */
export default function UiKitPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <UiKit />;
}
