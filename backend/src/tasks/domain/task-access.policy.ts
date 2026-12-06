import { ForbiddenException } from '@nestjs/common';
import { Task, TaskStatus } from '@prisma/client';
import { AuthUser, isManagerRole } from '../../common/auth/auth-user';

export class TaskAccessPolicy {
  /** Admins/managers see all tasks; workers only tasks assigned to them. */
  static canAccess(task: Pick<Task, 'assignedToId'>, user: AuthUser): boolean {
    return isManagerRole(user.role) || task.assignedToId === user.id;
  }

  static assertCanAccess(task: Pick<Task, 'assignedToId'>, user: AuthUser): void {
    if (!TaskAccessPolicy.canAccess(task, user)) {
      throw new ForbiddenException('You can only access tasks assigned to you');
    }
  }

  /** Overdue = due date before today (UTC) and not done. Computed, never stored. */
  static isOverdue(task: Pick<Task, 'dueDate' | 'status'>, today: Date): boolean {
    return task.status !== TaskStatus.DONE && task.dueDate !== null && task.dueDate < today;
  }
}
