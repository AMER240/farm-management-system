import { ConflictException } from '@nestjs/common';
import { Role, TaskStatus } from '@prisma/client';

/**
 * Strategy pattern: which status transitions a role may perform.
 * New roles get a new strategy instead of more if/else branches (OCP).
 */
export interface TaskTransitionStrategy {
  allowedTargets(from: TaskStatus): readonly TaskStatus[];
}

const FORWARD: Record<TaskStatus, readonly TaskStatus[]> = {
  [TaskStatus.TODO]: [TaskStatus.IN_PROGRESS],
  [TaskStatus.IN_PROGRESS]: [TaskStatus.DONE],
  [TaskStatus.DONE]: [],
};

const REOPEN: Record<TaskStatus, readonly TaskStatus[]> = {
  [TaskStatus.TODO]: [],
  [TaskStatus.IN_PROGRESS]: [TaskStatus.TODO],
  [TaskStatus.DONE]: [TaskStatus.TODO, TaskStatus.IN_PROGRESS],
};

/** Workers only move their tasks forward: TODO -> IN_PROGRESS -> DONE. */
export class WorkerTransitionStrategy implements TaskTransitionStrategy {
  allowedTargets(from: TaskStatus): readonly TaskStatus[] {
    return FORWARD[from];
  }
}

/** Admins and managers move forward and may also reopen tasks. */
export class ManagerTransitionStrategy implements TaskTransitionStrategy {
  allowedTargets(from: TaskStatus): readonly TaskStatus[] {
    return [...FORWARD[from], ...REOPEN[from]];
  }
}

export class TaskTransitionPolicy {
  private static readonly strategies: Record<Role, TaskTransitionStrategy> = {
    [Role.ADMIN]: new ManagerTransitionStrategy(),
    [Role.MANAGER]: new ManagerTransitionStrategy(),
    [Role.WORKER]: new WorkerTransitionStrategy(),
  };

  static forRole(role: Role): TaskTransitionStrategy {
    return TaskTransitionPolicy.strategies[role];
  }

  static assertTransition(role: Role, from: TaskStatus, to: TaskStatus): void {
    if (from === to) {
      throw new ConflictException(`Task is already ${to}`);
    }
    if (!TaskTransitionPolicy.forRole(role).allowedTargets(from).includes(to)) {
      throw new ConflictException(`Role ${role} cannot change task status from ${from} to ${to}`);
    }
  }
}
