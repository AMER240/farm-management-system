import type { Metadata } from "next";
import { TaskDetailView } from "@/components/tasks/task-detail-view";

export const metadata: Metadata = { title: "Görev ayrıntısı" };

export default async function TaskDetailPage({ params }: PageProps<"/tasks/[id]">) {
  const { id } = await params;
  return <TaskDetailView id={id} />;
}
