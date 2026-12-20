import type { Metadata } from "next";
import { DashboardView } from "@/components/reports/dashboard-view";

export const metadata: Metadata = { title: "Gösterge paneli" };

export default function DashboardPage() {
  return <DashboardView />;
}
