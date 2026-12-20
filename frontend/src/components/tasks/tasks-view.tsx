"use client";

import { Calendar, LayoutGrid, List, MessageSquare, Pencil, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { FormError } from "@/components/ui/form-error";
import { Input, Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate } from "@/lib/format";
import { taskPriorityLabels, taskStatusLabels, toOptions } from "@/lib/labels";
import { isManager } from "@/lib/navigation";
import {
  allowedTaskStatusTransitions,
  canAccessTask,
  isReopenTransition,
  transitionActionLabel,
} from "@/lib/task-rules";
import { useAuthActor, type AuthActor } from "@/lib/use-auth-user";
import type { Paginated } from "@/types/common";
import type { Task, TaskStatus } from "@/types/tasks";
import { TaskForm } from "./task-form";
import { useAssignableUsers } from "./use-assignable-users";

const PAGE_SIZE = 20;
const BOARD_STATUSES: readonly TaskStatus[] = ["TODO", "IN_PROGRESS", "DONE"];

const NO_FILTERS = {
  status: "",
  assignedToId: "",
  priority: "",
  dueFrom: "",
  dueTo: "",
  overdue: "",
};

interface TasksViewProps {
  /** Optional explicit actor override for tests. */
  actor?: AuthActor;
}

export function TasksView({ actor: actorOverride }: TasksViewProps) {
  const toast = useToast();
  const { actor } = useAuthActor(actorOverride);
  const canManage = actor !== null && isManager(actor.role);

  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [modalMode, setModalMode] = useState<"create" | Task | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [pendingStatusKey, setPendingStatusKey] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<unknown>(null);

  const assigneesQuery = useAssignableUsers(canManage);

  const dueRangeError =
    filters.dueFrom && filters.dueTo && filters.dueFrom > filters.dueTo
      ? "Bitiş tarihi başlangıç tarihinden önce olamaz."
      : undefined;

  const tasksQuery = useApiQuery<Paginated<Task>>(dueRangeError ? null : "/tasks", {
    status: filters.status,
    assignedToId: canManage ? filters.assignedToId : undefined,
    priority: filters.priority,
    dueFrom: filters.dueFrom,
    dueTo: filters.dueTo,
    overdue: filters.overdue,
    page,
    limit: PAGE_SIZE,
  });

  const bindFilter = (name: keyof typeof NO_FILTERS) => ({
    value: filters[name],
    onChange: (event: { target: { value: string } }) => {
      setFilters((current) => ({ ...current, [name]: event.target.value }));
      setPage(1);
    },
  });

  const isFiltered = Object.values(filters).some(Boolean);
  const resetFilters = () => {
    setFilters(NO_FILTERS);
    setPage(1);
  };

  async function handleQuickTransition(task: Task, nextStatus: TaskStatus) {
    const key = `${task.id}:${nextStatus}`;
    setPendingStatusKey(key);
    setStatusError(null);
    try {
      const updated = await api.patch<Task>(`/tasks/${task.id}/status`, { status: nextStatus });
      const label = taskStatusLabels[updated.status].label;
      toast.success(
        isReopenTransition(task.status, updated.status)
          ? `"${updated.title}" görevi '${label}' olarak yeniden açıldı.`
          : `"${updated.title}" görevi '${label}' olarak güncellendi.`,
      );
      tasksQuery.refetch();
    } catch (caught) {
      setStatusError(caught);
    } finally {
      setPendingStatusKey(null);
    }
  }

  const columns: Column<Task>[] = [
    {
      header: "Görev",
      cell: (task) => (
        <div className="flex flex-col gap-0.5">
          <Link
            href={`/tasks/${task.id}`}
            className="font-semibold text-brand hover:underline"
          >
            {task.title}
          </Link>
          {task.description && (
            <span className="line-clamp-1 text-xs text-ink-muted">{task.description}</span>
          )}
        </div>
      ),
    },
    {
      header: "Durum",
      cell: (task) => <StatusBadge {...taskStatusLabels[task.status]} />,
    },
    {
      header: "Öncelik",
      cell: (task) => <StatusBadge {...taskPriorityLabels[task.priority]} />,
    },
    {
      header: "Atanan",
      cell: (task) => task.assignedTo.fullName,
    },
    {
      header: "Son teslim",
      cell: (task) => (
        <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
          <span className="tabular-nums">
            {task.dueDate ? formatDate(task.dueDate) : "Belirtilmemiş"}
          </span>
          {task.isOverdue && <Badge tone="danger">Gecikmiş</Badge>}
        </div>
      ),
    },
    {
      header: "Yorum",
      align: "right",
      cell: (task) => task.commentCount,
    },
    {
      header: "İşlemler",
      align: "right",
      cell: (task) => (
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/tasks/${task.id}`}
            className="rounded-md px-2.5 py-1.5 text-sm font-medium text-brand hover:bg-brand-soft"
          >
            Ayrıntılar
          </Link>
          {canManage && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`${task.title} görevini düzenle`}
              onClick={() => setModalMode(task)}
            >
              <Pencil aria-hidden className="size-4" />
              Düzenle
            </Button>
          )}
        </div>
      ),
    },
  ];

  const closeModal = () => {
    if (!isSaving) setModalMode(null);
  };

  const tasks = tasksQuery.data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Görevler"
        description={
          canManage
            ? "Çalışan görevlerini oluşturun, atayın ve durum geçişlerini takip edin."
            : "Size atanan görevleri görüntüleyin, durumlarını güncelleyin ve yorum ekleyin."
        }
        actions={
          <>
            <div role="group" aria-label="Görünüm seçimi" className="flex gap-1">
              <Button
                variant={viewMode === "board" ? "primary" : "secondary"}
                size="sm"
                aria-pressed={viewMode === "board"}
                onClick={() => setViewMode("board")}
              >
                <LayoutGrid aria-hidden className="size-4" />
                Pano
              </Button>
              <Button
                variant={viewMode === "list" ? "primary" : "secondary"}
                size="sm"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
              >
                <List aria-hidden className="size-4" />
                Liste
              </Button>
            </div>
            {canManage && (
              <Button onClick={() => setModalMode("create")}>
                <Plus aria-hidden className="size-4" />
                Görev ekle
              </Button>
            )}
          </>
        }
      />

      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Select
            label="Durum"
            placeholder="Tümü"
            options={toOptions(taskStatusLabels)}
            {...bindFilter("status")}
          />
          <Select
            label="Öncelik"
            placeholder="Tümü"
            options={toOptions(taskPriorityLabels)}
            {...bindFilter("priority")}
          />
          {canManage && (
            <Select
              label="Atanan kişi"
              placeholder="Tümü"
              options={assigneesQuery.items.map((u) => ({ value: u.id, label: u.name }))}
              {...bindFilter("assignedToId")}
            />
          )}
          <Select
            label="Gecikme"
            placeholder="Tümü"
            options={[
              { value: "true", label: "Yalnızca gecikmiş" },
              { value: "false", label: "Gecikmemiş" },
            ]}
            {...bindFilter("overdue")}
          />
          <Input label="Teslim başlangıç" type="date" {...bindFilter("dueFrom")} />
          <Input
            label="Teslim bitiş"
            type="date"
            error={dueRangeError}
            {...bindFilter("dueTo")}
          />
        </div>
        {isFiltered && (
          <div className="mt-3 flex justify-end">
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              Filtreleri temizle
            </Button>
          </div>
        )}
      </div>

      <FormError error={statusError} />

      {viewMode === "list" ? (
        <DataTable
          caption="Görevler"
          columns={columns}
          rows={tasksQuery.data?.items}
          getRowKey={(task) => task.id}
          isLoading={tasksQuery.isLoading}
          error={tasksQuery.error}
          onRetry={tasksQuery.refetch}
          empty={
            dueRangeError ? (
              <EmptyState
                title="Tarih aralığı geçersiz"
                description="Bitiş tarihi başlangıç tarihinden önce olamaz."
              />
            ) : isFiltered ? (
              <EmptyState
                title="Filtrelere uyan görev yok"
                description="Filtre kriterlerinizi değiştirin veya temizleyin."
                action={
                  <Button variant="secondary" size="sm" onClick={resetFilters}>
                    Filtreleri temizle
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="Henüz görev yok"
                description={
                  canManage
                    ? "İlk görevi oluşturup bir çalışana atayabilirsiniz."
                    : "Size atanmış bir görev bulunmuyor."
                }
                action={
                  canManage ? (
                    <Button size="sm" onClick={() => setModalMode("create")}>
                      Görev ekle
                    </Button>
                  ) : undefined
                }
              />
            )
          }
        />
      ) : tasksQuery.error ? (
        <div className="rounded-lg border border-line bg-surface">
          <ErrorState error={tasksQuery.error} onRetry={tasksQuery.refetch} />
        </div>
      ) : dueRangeError ? (
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState
            title="Tarih aralığı geçersiz"
            description="Bitiş tarihi başlangıç tarihinden önce olamaz."
          />
        </div>
      ) : tasksQuery.isLoading && !tasksQuery.data ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {BOARD_STATUSES.map((status) => (
            <div
              key={status}
              className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4"
            >
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          {isFiltered ? (
            <EmptyState
              title="Filtrelere uyan görev yok"
              description="Filtre kriterlerinizi değiştirin veya temizleyin."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Filtreleri temizle
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="Henüz görev yok"
              description={
                canManage
                  ? "İlk görevi oluşturup bir çalışana atayabilirsiniz."
                  : "Size atanmış bir görev bulunmuyor."
              }
              action={
                canManage ? (
                  <Button size="sm" onClick={() => setModalMode("create")}>
                    Görev ekle
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      ) : (
        <div
          aria-busy={tasksQuery.isLoading}
          className="grid gap-4 lg:grid-cols-3"
        >
          {BOARD_STATUSES.map((status) => {
            const columnTasks = tasks.filter((task) => task.status === status);
            const statusMeta = taskStatusLabels[status];
            return (
              <section
                key={status}
                aria-label={statusMeta.label}
                className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold">{statusMeta.label}</h2>
                    <StatusBadge {...statusMeta} />
                  </div>
                  <span className="text-xs font-semibold text-ink-muted tabular-nums">
                    {columnTasks.length}
                  </span>
                </div>

                {columnTasks.length === 0 ? (
                  <p className="py-6 text-center text-sm text-ink-muted">Bu durumda görev yok.</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {columnTasks.map((task) => {
                      const transitions =
                        actor && canAccessTask(task, actor)
                          ? allowedTaskStatusTransitions(actor.role, task.status)
                          : [];
                      return (
                        <li
                          key={task.id}
                          className="flex flex-col gap-2.5 rounded-md border border-line bg-canvas/45 p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/tasks/${task.id}`}
                              className="font-semibold text-brand hover:underline"
                            >
                              {task.title}
                            </Link>
                            <StatusBadge {...taskPriorityLabels[task.priority]} />
                          </div>

                          {task.description && (
                            <p className="line-clamp-2 text-xs text-ink-muted">
                              {task.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                            <span className="inline-flex items-center gap-1">
                              <UserRound aria-hidden className="size-3.5" />
                              {task.assignedTo.fullName}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Calendar aria-hidden className="size-3.5" />
                              {task.dueDate ? formatDate(task.dueDate) : "Teslim tarihi yok"}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <MessageSquare aria-hidden className="size-3.5" />
                              {task.commentCount}
                            </span>
                          </div>

                          {task.isOverdue && (
                            <div>
                              <Badge tone="danger">Gecikmiş</Badge>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
                            {transitions.map((target) => {
                              const key = `${task.id}:${target}`;
                              return (
                                <Button
                                  key={target}
                                  variant={isReopenTransition(task.status, target) ? "secondary" : "ghost"}
                                  size="sm"
                                  disabled={pendingStatusKey !== null}
                                  isLoading={pendingStatusKey === key}
                                  onClick={() => handleQuickTransition(task, target)}
                                >
                                  {transitionActionLabel(task.status, target)}
                                </Button>
                              );
                            })}
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`${task.title} görevini düzenle`}
                                onClick={() => setModalMode(task)}
                              >
                                <Pencil aria-hidden className="size-3.5" />
                                Düzenle
                              </Button>
                            )}
                            <Link
                              href={`/tasks/${task.id}`}
                              className="ml-auto rounded-md px-2 py-1 text-xs font-medium text-brand hover:bg-brand-soft"
                            >
                              Ayrıntılar
                            </Link>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {tasksQuery.data && <Pagination {...tasksQuery.data} onPageChange={setPage} />}

      <Modal
        open={modalMode !== null}
        onClose={closeModal}
        isBusy={isSaving}
        title={modalMode === "create" ? "Yeni görev" : "Görevi düzenle"}
      >
        {modalMode !== null && (
          <TaskForm
            task={modalMode === "create" ? undefined : modalMode}
            assignees={assigneesQuery.items}
            onPendingChange={setIsSaving}
            onCancel={closeModal}
            onSaved={(saved) => {
              setIsSaving(false);
              setModalMode(null);
              toast.success(
                modalMode === "create"
                  ? `"${saved.title}" görevi oluşturuldu.`
                  : `"${saved.title}" görevi güncellendi.`,
              );
              tasksQuery.refetch();
            }}
          />
        )}
      </Modal>
    </>
  );
}
