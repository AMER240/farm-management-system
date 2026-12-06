import { Task, TaskComment, User } from '@prisma/client';
import { formatDateOnly } from '../common/validation/date-only';
import { TaskAccessPolicy } from './domain/task-access.policy';
import { TaskCommentResponseDto } from './dto/task-comment.dto';
import { TaskResponseDto } from './dto/task.dto';

type UserRef = Pick<User, 'id' | 'fullName'>;

export type TaskWithRefs = Task & {
  assignedTo: UserRef;
  createdBy: UserRef;
  _count: { comments: number };
};

export type CommentWithUser = TaskComment & { user: UserRef };

export function toTaskResponse(t: TaskWithRefs, today: Date): TaskResponseDto {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate ? formatDateOnly(t.dueDate) : null,
    isOverdue: TaskAccessPolicy.isOverdue(t, today),
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    assignedTo: { id: t.assignedTo.id, fullName: t.assignedTo.fullName },
    createdBy: { id: t.createdBy.id, fullName: t.createdBy.fullName },
    commentCount: t._count.comments,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export function toCommentResponse(c: CommentWithUser): TaskCommentResponseDto {
  return {
    id: c.id,
    taskId: c.taskId,
    user: { id: c.user.id, fullName: c.user.fullName },
    content: c.content,
    createdAt: c.createdAt.toISOString(),
  };
}
