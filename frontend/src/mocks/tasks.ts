import { todayUtc } from "@/lib/format";
import { isManager } from "@/lib/navigation";
import {
  allowedTaskStatusTransitions,
  computeIsOverdue,
  TASK_COMMENT_MAX,
  TASK_DESCRIPTION_MAX,
  TASK_TITLE_MAX,
} from "@/lib/task-rules";
import type { Paginated } from "@/types/common";
import type {
  CreateTaskCommentInput,
  CreateTaskInput,
  Task,
  TaskComment,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
  UpdateTaskStatusInput,
} from "@/types/tasks";
import type { Role, User } from "@/types/users";
import * as fixtures from "./fixtures";
import { MockError } from "./mock-error";

export interface TaskMockRequest {
  params: string[];
  query: URLSearchParams;
  body: unknown;
  user: User | null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_PRIORITIES = new Set<TaskPriority>(["LOW", "MEDIUM", "HIGH"]);
const VALID_STATUSES = new Set<TaskStatus>(["TODO", "IN_PROGRESS", "DONE"]);

const clone = <T>(items: T[]): T[] => items.map((item) => structuredClone(item));

let mockTasks: Task[] = clone(fixtures.tasks);
let mockTaskComments: TaskComment[] = clone(fixtures.taskComments);

/** Restores in-memory task fixtures to their initial state (used by tests). */
export function resetTasksMocks(): void {
  mockTasks = clone(fixtures.tasks);
  mockTaskComments = clone(fixtures.taskComments);
}

export const getMockTasks = (): Task[] => mockTasks;
export const getMockTaskComments = (): TaskComment[] => mockTaskComments;

function paginate<T>(items: T[], query: URLSearchParams): Paginated<T> {
  const page = Number(query.get("page") ?? 1);
  const limit = Number(query.get("limit") ?? 20);
  return {
    items: items.slice((page - 1) * limit, page * limit),
    total: items.length,
    page,
    limit,
  };
}

function assertManager(user: User | null): void {
  if (user && !isManager(user.role)) {
    throw new MockError(403, "Forbidden resource");
  }
}

function assertCanAccess(task: Task, user: User | null): void {
  if (user && !isManager(user.role) && task.assignedTo.id !== user.id) {
    throw new MockError(403, "You can only access tasks assigned to you");
  }
}

function hydrateTask(task: Task): Task {
  return {
    ...task,
    isOverdue: computeIsOverdue(task, todayUtc()),
  };
}

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.dueDate === null && b.dueDate !== null) return 1;
    if (a.dueDate !== null && b.dueDate === null) return -1;
    if (a.dueDate !== null && b.dueDate !== null && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function resolveAssignee(assignedToId: string | undefined): User {
  if (!assignedToId) throw new MockError(400, "assignedToId is required");
  const assignee = fixtures.users.find((u) => u.id === assignedToId);
  if (!assignee) throw new MockError(404, "Assignee not found");
  if (!assignee.active) throw new MockError(400, "Cannot assign a task to an inactive user");
  return assignee;
}

export function listTasks({ query, user }: TaskMockRequest): Paginated<Task> {
  const isWorker = user?.role === "WORKER";
  const status = query.get("status");
  const priority = query.get("priority");
  const assignedToId = isWorker ? user.id : query.get("assignedToId");
  const dueFrom = query.get("dueFrom");
  const dueTo = query.get("dueTo");
  const overdue = query.get("overdue");

  const filtered = sortTasks(mockTasks.map(hydrateTask)).filter((task) => {
    if (status && task.status !== status) return false;
    if (priority && task.priority !== priority) return false;
    if (assignedToId && task.assignedTo.id !== assignedToId) return false;
    if (dueFrom && (task.dueDate === null || task.dueDate < dueFrom)) return false;
    if (dueTo && (task.dueDate === null || task.dueDate > dueTo)) return false;
    if (overdue !== null && String(task.isOverdue) !== overdue) return false;
    return true;
  });

  return paginate(filtered, query);
}

export function getTask({ params: [id], user }: TaskMockRequest): Task {
  const task = mockTasks.find((t) => t.id === id);
  if (!task) throw new MockError(404, "Task not found");
  assertCanAccess(task, user);
  return hydrateTask(task);
}

export function createTask({ body, user }: TaskMockRequest): Task {
  assertManager(user);
  const input = (body ?? {}) as Partial<CreateTaskInput>;

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title || title.length > TASK_TITLE_MAX) {
    throw new MockError(400, "title must be between 1 and 200 characters");
  }

  let description: string | null = null;
  if (typeof input.description === "string") {
    const trimmed = input.description.trim();
    if (trimmed.length > TASK_DESCRIPTION_MAX) {
      throw new MockError(400, "description must be at most 2000 characters");
    }
    description = trimmed || null;
  }

  const assignee = resolveAssignee(input.assignedToId);

  const priority = input.priority ?? "MEDIUM";
  if (!VALID_PRIORITIES.has(priority)) {
    throw new MockError(400, "priority must be LOW, MEDIUM, or HIGH");
  }

  let dueDate: string | null = null;
  if (input.dueDate !== undefined && input.dueDate !== "") {
    if (!DATE_RE.test(input.dueDate)) {
      throw new MockError(400, "dueDate must be a valid YYYY-MM-DD date");
    }
    if (input.dueDate < todayUtc()) {
      throw new MockError(400, "dueDate cannot be in the past");
    }
    dueDate = input.dueDate;
  }

  const now = new Date().toISOString();
  const creator = user ?? fixtures.users[1];
  const created: Task = hydrateTask({
    id: crypto.randomUUID(),
    title,
    description,
    status: "TODO",
    priority,
    dueDate,
    isOverdue: false,
    completedAt: null,
    assignedTo: { id: assignee.id, fullName: assignee.name },
    createdBy: { id: creator.id, fullName: creator.name },
    commentCount: 0,
    createdAt: now,
    updatedAt: now,
  });
  mockTasks.unshift(created);
  return created;
}

export function updateTask({ params: [id], body, user }: TaskMockRequest): Task {
  assertManager(user);
  const index = mockTasks.findIndex((t) => t.id === id);
  if (index === -1) throw new MockError(404, "Task not found");
  const current = mockTasks[index];
  const input = (body ?? {}) as Partial<UpdateTaskInput>;

  let title = current.title;
  if (input.title !== undefined) {
    title = input.title.trim();
    if (!title || title.length > TASK_TITLE_MAX) {
      throw new MockError(400, "title must be between 1 and 200 characters");
    }
  }

  let description = current.description;
  if (input.description !== undefined) {
    if (input.description === null) {
      description = null;
    } else {
      const trimmed = input.description.trim();
      if (trimmed.length > TASK_DESCRIPTION_MAX) {
        throw new MockError(400, "description must be at most 2000 characters");
      }
      description = trimmed || null;
    }
  }

  let assignedTo = current.assignedTo;
  if (input.assignedToId !== undefined) {
    const assignee = resolveAssignee(input.assignedToId);
    assignedTo = { id: assignee.id, fullName: assignee.name };
  }

  let priority = current.priority;
  if (input.priority !== undefined) {
    if (!VALID_PRIORITIES.has(input.priority)) {
      throw new MockError(400, "priority must be LOW, MEDIUM, or HIGH");
    }
    priority = input.priority;
  }

  let dueDate = current.dueDate;
  if (input.dueDate !== undefined) {
    if (input.dueDate === null || input.dueDate === "") {
      dueDate = null;
    } else {
      if (!DATE_RE.test(input.dueDate)) {
        throw new MockError(400, "dueDate must be a valid YYYY-MM-DD date");
      }
      dueDate = input.dueDate;
    }
  }

  const updated = hydrateTask({
    ...current,
    title,
    description,
    assignedTo,
    priority,
    dueDate,
    updatedAt: new Date().toISOString(),
  });
  mockTasks[index] = updated;
  return updated;
}

export function updateTaskStatus({ params: [id], body, user }: TaskMockRequest): Task {
  const index = mockTasks.findIndex((t) => t.id === id);
  if (index === -1) throw new MockError(404, "Task not found");
  const current = mockTasks[index];
  assertCanAccess(current, user);

  const input = (body ?? {}) as Partial<UpdateTaskStatusInput>;
  const nextStatus = input.status;
  if (!nextStatus || !VALID_STATUSES.has(nextStatus)) {
    throw new MockError(400, "status must be TODO, IN_PROGRESS, or DONE");
  }

  const effectiveRole: Role = user?.role ?? "MANAGER";
  if (current.status === nextStatus) {
    throw new MockError(409, `Task is already ${nextStatus}`);
  }
  const allowed = allowedTaskStatusTransitions(effectiveRole, current.status);
  if (!allowed.includes(nextStatus)) {
    throw new MockError(
      409,
      `Role ${effectiveRole} cannot change task status from ${current.status} to ${nextStatus}`,
    );
  }

  const now = new Date().toISOString();
  const updated = hydrateTask({
    ...current,
    status: nextStatus,
    completedAt: nextStatus === "DONE" ? now : null,
    updatedAt: now,
  });
  mockTasks[index] = updated;
  return updated;
}

export function listTaskComments({ params: [taskId], query, user }: TaskMockRequest): Paginated<TaskComment> {
  const task = mockTasks.find((t) => t.id === taskId);
  if (!task) throw new MockError(404, "Task not found");
  assertCanAccess(task, user);

  const comments = mockTaskComments
    .filter((c) => c.taskId === taskId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return paginate(comments, query);
}

export function createTaskComment({ params: [taskId], body, user }: TaskMockRequest): TaskComment {
  const index = mockTasks.findIndex((t) => t.id === taskId);
  if (index === -1) throw new MockError(404, "Task not found");
  const task = mockTasks[index];
  assertCanAccess(task, user);

  const input = (body ?? {}) as Partial<CreateTaskCommentInput>;
  const content = typeof input.content === "string" ? input.content.trim() : "";
  if (!content || content.length > TASK_COMMENT_MAX) {
    throw new MockError(400, "content must be between 1 and 2000 characters");
  }

  const now = new Date().toISOString();
  const author = user ?? fixtures.users[1];
  const created: TaskComment = {
    id: crypto.randomUUID(),
    taskId,
    user: { id: author.id, fullName: author.name },
    content,
    createdAt: now,
  };
  mockTaskComments.push(created);
  mockTasks[index] = {
    ...task,
    commentCount: task.commentCount + 1,
    updatedAt: now,
  };
  return created;
}
