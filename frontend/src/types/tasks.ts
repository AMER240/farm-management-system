import type { DateOnly, Timestamp, UserRef } from "./common";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: DateOnly | null;
  isOverdue: boolean;
  completedAt: Timestamp | null;
  assignedTo: UserRef;
  createdBy: UserRef;
  commentCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaskComment {
  id: string;
  taskId: string;
  user: UserRef;
  content: string;
  createdAt: Timestamp;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  assignedToId: string;
  priority?: TaskPriority;
  dueDate?: DateOnly;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  assignedToId?: string;
  priority?: TaskPriority;
  dueDate?: DateOnly | null;
}

export interface UpdateTaskStatusInput {
  status: TaskStatus;
}

export interface CreateTaskCommentInput {
  content: string;
}
