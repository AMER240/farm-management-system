import { todayUtc } from "@/lib/format";
import { isManager } from "@/lib/navigation";
import type { DateOnly } from "@/types/common";
import type { Task, TaskStatus } from "@/types/tasks";
import type { Role } from "@/types/users";

export const TASK_TITLE_MAX = 200;
export const TASK_DESCRIPTION_MAX = 2000;
export const TASK_COMMENT_MAX = 2000;

/**
 * Strategy pattern mirroring backend BE-07 `TaskTransitionStrategy`:
 * defines which status transitions each role may perform.
 */
export interface TaskTransitionStrategy {
  allowedTargets(from: TaskStatus): readonly TaskStatus[];
}

const FORWARD_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  TODO: ["IN_PROGRESS"],
  IN_PROGRESS: ["DONE"],
  DONE: [],
};

const REOPEN_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  TODO: [],
  IN_PROGRESS: ["TODO"],
  DONE: ["TODO", "IN_PROGRESS"],
};

const workerStrategy: TaskTransitionStrategy = {
  allowedTargets: (from) => FORWARD_TRANSITIONS[from],
};

const managerStrategy: TaskTransitionStrategy = {
  allowedTargets: (from) => [...FORWARD_TRANSITIONS[from], ...REOPEN_TRANSITIONS[from]],
};

const STRATEGIES: Record<Role, TaskTransitionStrategy> = {
  ADMIN: managerStrategy,
  MANAGER: managerStrategy,
  WORKER: workerStrategy,
};

export function allowedTaskStatusTransitions(role: Role, from: TaskStatus): readonly TaskStatus[] {
  return STRATEGIES[role].allowedTargets(from);
}

export function isReopenTransition(from: TaskStatus, to: TaskStatus): boolean {
  return REOPEN_TRANSITIONS[from].includes(to);
}

/** True if the signed-in user may view/comment/update status on a task. */
export function canAccessTask(
  task: Pick<Task, "assignedTo">,
  actor: { id: string; role: Role } | null,
): boolean {
  if (!actor) return false;
  return isManager(actor.role) || task.assignedTo.id === actor.id;
}

/** Overdue = dueDate < todayUtc and not DONE. */
export function computeIsOverdue(
  task: Pick<Task, "dueDate" | "status">,
  today: DateOnly = todayUtc(),
): boolean {
  return task.status !== "DONE" && task.dueDate !== null && task.dueDate < today;
}

/** Validates optional due date on create (cannot be in the past against UTC day). */
export function validateTaskDueDateOnCreate(
  dueDate: DateOnly,
  today: DateOnly = todayUtc(),
): string | undefined {
  if (!dueDate) return undefined;
  if (dueDate < today) {
    return "Son teslim tarihi bugünden önce olamaz.";
  }
  return undefined;
}

export function transitionActionLabel(from: TaskStatus, to: TaskStatus): string {
  if (from === "DONE" && to === "TODO") return "Yapılacak olarak yeniden aç";
  if (from === "DONE" && to === "IN_PROGRESS") return "Devam ediyor olarak yeniden aç";
  if (from === "IN_PROGRESS" && to === "TODO") return "Yapılacak durumuna geri al";
  if (to === "IN_PROGRESS") return "Devam ediyor olarak işaretle";
  if (to === "DONE") return "Tamamlandı olarak işaretle";
  return "Durumu güncelle";
}
