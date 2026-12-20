"use client";

import { ArrowLeft, Pencil, Send } from "lucide-react";
import Link from "next/link";
import { useState, type SubmitEvent } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { useApiQuery } from "@/lib/api/use-api-query";
import { formatDate, formatDateTime } from "@/lib/format";
import { taskPriorityLabels, taskStatusLabels } from "@/lib/labels";
import { isManager } from "@/lib/navigation";
import {
  allowedTaskStatusTransitions,
  canAccessTask,
  isReopenTransition,
  TASK_COMMENT_MAX,
  transitionActionLabel,
} from "@/lib/task-rules";
import { useAuthActor, type AuthActor } from "@/lib/use-auth-user";
import type { Paginated } from "@/types/common";
import type { CreateTaskCommentInput, Task, TaskComment, TaskStatus } from "@/types/tasks";
import { TaskForm } from "./task-form";

const COMMENTS_PAGE_SIZE = 20;

interface TaskDetailViewProps {
  id: string;
  /** Optional explicit actor override for tests. */
  actor?: AuthActor;
}

export function TaskDetailView({ id, actor: actorOverride }: TaskDetailViewProps) {
  const toast = useToast();
  const { actor } = useAuthActor(actorOverride);
  const canManage = actor !== null && isManager(actor.role);

  const [commentsPage, setCommentsPage] = useState(1);
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [pendingStatus, setPendingStatus] = useState<TaskStatus | null>(null);
  const [statusError, setStatusError] = useState<unknown>(null);

  const [commentText, setCommentText] = useState("");
  const [commentValidationError, setCommentValidationError] = useState<string>();
  const [commentSubmitError, setCommentSubmitError] = useState<unknown>(null);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  const taskQuery = useApiQuery<Task>(`/tasks/${id}`);
  const commentsQuery = useApiQuery<Paginated<TaskComment>>(
    taskQuery.data ? `/tasks/${id}/comments` : null,
    { page: commentsPage, limit: COMMENTS_PAGE_SIZE },
  );

  const backLink = (
    <Link
      href="/tasks"
      className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-brand hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Görevlere dön
    </Link>
  );

  if (taskQuery.error) {
    return (
      <>
        {backLink}
        <div className="rounded-lg border border-line bg-surface">
          <ErrorState error={taskQuery.error} onRetry={taskQuery.refetch} />
        </div>
      </>
    );
  }

  if (!taskQuery.data) {
    return (
      <>
        {backLink}
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
          <Skeleton className="h-7 w-64" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        </div>
      </>
    );
  }

  const task = taskQuery.data;
  const hasTaskAccess = canAccessTask(task, actor);
  const allowedTransitions =
    actor && hasTaskAccess ? allowedTaskStatusTransitions(actor.role, task.status) : [];

  async function handleStatusChange(nextStatus: TaskStatus) {
    setPendingStatus(nextStatus);
    setStatusError(null);
    try {
      const updated = await api.patch<Task>(`/tasks/${task.id}/status`, { status: nextStatus });
      const label = taskStatusLabels[updated.status].label;
      toast.success(
        isReopenTransition(task.status, updated.status)
          ? `Görev '${label}' olarak yeniden açıldı.`
          : `Görev durumu '${label}' olarak güncellendi.`,
      );
      taskQuery.refetch();
    } catch (caught) {
      setStatusError(caught);
    } finally {
      setPendingStatus(null);
    }
  }

  async function handleCommentSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) {
      setCommentValidationError("Yorum metni zorunludur.");
      return;
    }
    if (trimmed.length > TASK_COMMENT_MAX) {
      setCommentValidationError(`Yorum en fazla ${TASK_COMMENT_MAX} karakter olabilir.`);
      return;
    }

    setCommentValidationError(undefined);
    setCommentSubmitError(null);
    setIsSubmittingComment(true);

    try {
      const payload: CreateTaskCommentInput = { content: trimmed };
      await api.post<TaskComment>(`/tasks/${task.id}/comments`, payload);
      setCommentText("");
      toast.success("Yorum eklendi.");
      commentsQuery.refetch();
      taskQuery.refetch();
    } catch (caught) {
      setCommentSubmitError(caught);
    } finally {
      setIsSubmittingComment(false);
    }
  }

  const closeEditModal = () => {
    if (!isSavingEdit) setIsEditing(false);
  };

  return (
    <>
      {backLink}
      <PageHeader
        title={task.title}
        description={`Atanan: ${task.assignedTo.fullName} · Oluşturan: ${task.createdBy.fullName}`}
        actions={
          canManage && (
            <Button variant="secondary" onClick={() => setIsEditing(true)}>
              <Pencil aria-hidden className="size-4" />
              Görevi düzenle
            </Button>
          )
        }
      />

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">Görev bilgileri</h2>
          <StatusBadge {...taskStatusLabels[task.status]} />
          <StatusBadge {...taskPriorityLabels[task.priority]} />
          {task.isOverdue && <Badge tone="danger">Gecikmiş</Badge>}
        </div>

        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Durum</dt>
            <dd className="text-sm font-semibold">{taskStatusLabels[task.status].label}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Öncelik</dt>
            <dd className="text-sm font-semibold">{taskPriorityLabels[task.priority].label}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Atanan kişi</dt>
            <dd className="text-sm font-semibold">{task.assignedTo.fullName}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Son teslim tarihi</dt>
            <dd className="text-sm tabular-nums">
              {task.dueDate ? formatDate(task.dueDate) : "Belirtilmemiş"}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Tamamlanma zamanı</dt>
            <dd className="text-sm tabular-nums">
              {task.completedAt ? formatDateTime(task.completedAt) : "—"}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Oluşturulma</dt>
            <dd className="text-sm tabular-nums">{formatDateTime(task.createdAt)}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Son güncelleme</dt>
            <dd className="text-sm tabular-nums">{formatDateTime(task.updatedAt)}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-ink-muted">Yorum sayısı</dt>
            <dd className="text-sm font-semibold tabular-nums">{task.commentCount}</dd>
          </div>
        </dl>

        <div className="mt-4 border-t border-line pt-4">
          <h3 className="text-xs font-medium text-ink-muted">Açıklama</h3>
          <p className="mt-1 text-sm whitespace-pre-wrap">
            {task.description ?? "Açıklama eklenmemiş."}
          </p>
        </div>
      </section>

      {actor !== null && hasTaskAccess && (
        <section
          aria-label="Durum geçişleri"
          className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5"
        >
          <h2 className="text-base font-semibold">Durum güncelle</h2>
          {allowedTransitions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {allowedTransitions.map((target) => (
                <Button
                  key={target}
                  variant={isReopenTransition(task.status, target) ? "secondary" : "primary"}
                  disabled={pendingStatus !== null}
                  isLoading={pendingStatus === target}
                  onClick={() => handleStatusChange(target)}
                >
                  {transitionActionLabel(task.status, target)}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">
              Tamamlanan görevler yalnızca yöneticiler tarafından yeniden açılabilir.
            </p>
          )}
          <FormError error={statusError} />
        </section>
      )}

      <section aria-label="Yorumlar" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Yorumlar ({task.commentCount})</h2>
        </div>

        <div className="rounded-lg border border-line bg-surface">
          {commentsQuery.error ? (
            <ErrorState error={commentsQuery.error} onRetry={commentsQuery.refetch} />
          ) : commentsQuery.isLoading && !commentsQuery.data ? (
            <div className="flex flex-col gap-3 p-5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : !commentsQuery.data || commentsQuery.data.items.length === 0 ? (
            <EmptyState
              title="Henüz yorum yok"
              description="Görevle ilgili ilerleme veya not paylaşmak için ilk yorumu ekleyebilirsiniz."
            />
          ) : (
            <ol className="divide-y divide-line">
              {commentsQuery.data.items.map((comment) => (
                <li key={comment.id} className="flex flex-col gap-1.5 p-4 sm:px-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink">{comment.user.fullName}</span>
                    <time className="text-ink-muted tabular-nums">
                      {formatDateTime(comment.createdAt)}
                    </time>
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{comment.content}</p>
                </li>
              ))}
            </ol>
          )}
        </div>

        {commentsQuery.data && (
          <Pagination {...commentsQuery.data} onPageChange={setCommentsPage} />
        )}

        {actor !== null && hasTaskAccess && (
          <form
            noValidate
            onSubmit={handleCommentSubmit}
            className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5"
          >
            <Textarea
              label="Yorum ekle"
              required
              placeholder="İlerleme notunuzu veya açıklamanızı yazın..."
              value={commentText}
              error={commentValidationError}
              disabled={isSubmittingComment}
              onChange={(event) => {
                setCommentText(event.target.value);
                setCommentValidationError(undefined);
                setCommentSubmitError(null);
              }}
            />
            <FormError error={commentSubmitError} />
            <div className="flex justify-end">
              <Button type="submit" isLoading={isSubmittingComment}>
                <Send aria-hidden className="size-4" />
                Yorum ekle
              </Button>
            </div>
          </form>
        )}
      </section>

      <Modal
        open={isEditing}
        onClose={closeEditModal}
        isBusy={isSavingEdit}
        title="Görevi düzenle"
      >
        <TaskForm
          task={task}
          onPendingChange={setIsSavingEdit}
          onCancel={closeEditModal}
          onSaved={() => {
            setIsSavingEdit(false);
            setIsEditing(false);
            toast.success("Görev güncellendi.");
            taskQuery.refetch();
          }}
        />
      </Modal>
    </>
  );
}
