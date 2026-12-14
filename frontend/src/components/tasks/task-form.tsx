"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { ModalActions } from "@/components/ui/modal";
import { api } from "@/lib/api/client";
import { roleLabels, taskPriorityLabels, toOptions } from "@/lib/labels";
import {
  TASK_DESCRIPTION_MAX,
  TASK_TITLE_MAX,
  validateTaskDueDateOnCreate,
} from "@/lib/task-rules";
import type { CreateTaskInput, Task, TaskPriority, UpdateTaskInput } from "@/types/tasks";
import type { AssignableUser } from "@/types/users";
import { useAssignableUsers } from "./use-assignable-users";

interface TaskFormProps {
  task?: Task;
  /** Optional pre-loaded assignable users from GET /users/assignable. */
  assignees?: AssignableUser[];
  onSaved: (task: Task) => void;
  onCancel: () => void;
  onPendingChange?: (pending: boolean) => void;
}

interface TaskFormErrors {
  title?: string;
  description?: string;
  assignedToId?: string;
  dueDate?: string;
}

export function TaskForm({
  task,
  assignees: providedAssignees,
  onSaved,
  onCancel,
  onPendingChange,
}: TaskFormProps) {
  const isEditing = task !== undefined;
  const shouldFetch = providedAssignees === undefined;
  const assigneesQuery = useAssignableUsers(shouldFetch);
  const assignees = providedAssignees ?? assigneesQuery.items;

  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [assignedToId, setAssignedToId] = useState(task?.assignedTo.id ?? "");
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? "MEDIUM");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [errors, setErrors] = useState<TaskFormErrors>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const assigneeOptions = assignees.map((user) => ({
    value: user.id,
    label: `${user.name} (${roleLabels[user.role]})`,
  }));

  // If editing a task whose current assignee was later deactivated, keep their label visible
  // unless the manager picks another active user.
  if (isEditing && task && !assigneeOptions.some((o) => o.value === task.assignedTo.id)) {
    assigneeOptions.unshift({
      value: task.assignedTo.id,
      label: `${task.assignedTo.fullName} (Mevcut atanan)`,
    });
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: TaskFormErrors = {};

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      nextErrors.title = "Görev başlığı zorunludur.";
    } else if (trimmedTitle.length > TASK_TITLE_MAX) {
      nextErrors.title = `Görev başlığı en fazla ${TASK_TITLE_MAX} karakter olabilir.`;
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > TASK_DESCRIPTION_MAX) {
      nextErrors.description = `Açıklama en fazla ${TASK_DESCRIPTION_MAX} karakter olabilir.`;
    }

    if (!assignedToId) {
      nextErrors.assignedToId = "Atanan kişi seçimi zorunludur.";
    }

    if (!isEditing) {
      const dueError = validateTaskDueDateOnCreate(dueDate);
      if (dueError) nextErrors.dueDate = dueError;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);
    onPendingChange?.(true);

    try {
      let saved: Task;
      if (isEditing) {
        const payload: UpdateTaskInput = {
          title: trimmedTitle,
          description: trimmedDescription || null,
          assignedToId,
          priority,
          dueDate: dueDate || null,
        };
        saved = await api.patch<Task>(`/tasks/${task.id}`, payload);
      } else {
        const payload: CreateTaskInput = {
          title: trimmedTitle,
          ...(trimmedDescription ? { description: trimmedDescription } : {}),
          assignedToId,
          priority,
          ...(dueDate ? { dueDate } : {}),
        };
        saved = await api.post<Task>("/tasks", payload);
      }
      onSaved(saved);
    } catch (caught) {
      setSubmitError(caught);
    } finally {
      setIsSubmitting(false);
      onPendingChange?.(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Input
        label="Görev başlığı"
        required
        placeholder="Örn. Sulama pompasını onar"
        value={title}
        error={errors.title}
        disabled={isSubmitting}
        onChange={(event) => {
          setTitle(event.target.value);
          setErrors((prev) => ({ ...prev, title: undefined }));
        }}
      />

      <Textarea
        label="Açıklama"
        placeholder="Görevin ayrıntılarını yazın..."
        value={description}
        error={errors.description}
        disabled={isSubmitting}
        onChange={(event) => {
          setDescription(event.target.value);
          setErrors((prev) => ({ ...prev, description: undefined }));
        }}
      />

      <Select
        label="Atanan kişi"
        required
        placeholder={assigneesQuery.isLoading ? "Kullanıcılar yükleniyor..." : "Kişi seçin"}
        options={assigneeOptions}
        value={assignedToId}
        error={errors.assignedToId}
        hint="Yalnızca aktif kullanıcılar atanabilir."
        disabled={isSubmitting || assigneesQuery.isLoading}
        onChange={(event) => {
          setAssignedToId(event.target.value);
          setErrors((prev) => ({ ...prev, assignedToId: undefined }));
        }}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Öncelik"
          required
          options={toOptions(taskPriorityLabels)}
          value={priority}
          disabled={isSubmitting}
          onChange={(event) => setPriority(event.target.value as TaskPriority)}
        />
        <Input
          label="Son teslim tarihi"
          type="date"
          value={dueDate}
          error={errors.dueDate}
          hint={isEditing ? "Boş bırakırsanız teslim tarihi kaldırılır." : "İsteğe bağlı."}
          disabled={isSubmitting}
          onChange={(event) => {
            setDueDate(event.target.value);
            setErrors((prev) => ({ ...prev, dueDate: undefined }));
          }}
        />
      </div>

      <FormError error={submitError} />

      <ModalActions>
        <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {isEditing ? "Değişiklikleri kaydet" : "Görev oluştur"}
        </Button>
      </ModalActions>
    </form>
  );
}
