import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Task, TaskStatus } from '@prisma/client';
import { AuthUser, isManagerRole } from '../common/auth/auth-user';
import {
  paginated,
  Paginated,
  PaginationQueryDto,
  toSkipTake,
} from '../common/pagination/pagination-query.dto';
import { parseDateOnly, todayUtc } from '../common/validation/date-only';
import { TaskAccessPolicy } from './domain/task-access.policy';
import { TaskTransitionPolicy } from './domain/task-transition.strategy';
import { CreateTaskCommentDto, TaskCommentResponseDto } from './dto/task-comment.dto';
import {
  CreateTaskDto,
  ListTasksQueryDto,
  TaskResponseDto,
  UpdateTaskDto,
  UpdateTaskStatusDto,
} from './dto/task.dto';
import { toCommentResponse, toTaskResponse } from './tasks.mapper';
import { TasksRepository } from './tasks.repository';

@Injectable()
export class TasksService {
  /** Clock is overridable in tests. */
  now: () => Date = () => new Date();

  constructor(private readonly repo: TasksRepository) {}

  async list(query: ListTasksQueryDto, user: AuthUser): Promise<Paginated<TaskResponseDto>> {
    const today = todayUtc(this.now());
    const and: Prisma.TaskWhereInput[] = [];
    if (query.dueFrom || query.dueTo) {
      and.push({
        dueDate: {
          gte: query.dueFrom ? parseDateOnly(query.dueFrom) : undefined,
          lte: query.dueTo ? parseDateOnly(query.dueTo) : undefined,
        },
      });
    }
    const overdueWhere: Prisma.TaskWhereInput = {
      dueDate: { lt: today },
      status: { not: TaskStatus.DONE },
    };
    if (query.overdue === true) and.push(overdueWhere);
    if (query.overdue === false) {
      // SQL NOT does not include NULL dates when the task is still open.
      and.push({ OR: [{ dueDate: null }, { NOT: overdueWhere }] });
    }

    const where: Prisma.TaskWhereInput = {
      // Workers can only ever see their own tasks.
      assignedToId: isManagerRole(user.role) ? query.assignedToId : user.id,
      status: query.status,
      priority: query.priority,
      AND: and,
    };
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.repo.findMany(where, skip, take);
    return paginated(
      rows.map((t) => toTaskResponse(t, today)),
      total,
      query,
    );
  }

  async get(id: string, user: AuthUser): Promise<TaskResponseDto> {
    const task = await this.repo.findById(id);
    if (!task) throw new NotFoundException('Task not found');
    TaskAccessPolicy.assertCanAccess(task, user);
    return toTaskResponse(task, todayUtc(this.now()));
  }

  async create(dto: CreateTaskDto, user: AuthUser): Promise<TaskResponseDto> {
    const today = todayUtc(this.now());
    await this.assertActiveAssignee(dto.assignedToId);
    const dueDate = dto.dueDate ? parseDateOnly(dto.dueDate) : null;
    if (dueDate && dueDate < today) {
      throw new BadRequestException('dueDate cannot be in the past');
    }
    const task = await this.repo.create({
      title: dto.title,
      description: dto.description || null,
      assignedToId: dto.assignedToId,
      createdById: user.id,
      priority: dto.priority,
      dueDate,
    });
    return toTaskResponse(task, today);
  }

  async update(id: string, dto: UpdateTaskDto): Promise<TaskResponseDto> {
    const current = await this.repo.findPlain(id);
    if (!current) throw new NotFoundException('Task not found');
    if (dto.assignedToId && dto.assignedToId !== current.assignedToId) {
      await this.assertActiveAssignee(dto.assignedToId);
    }
    const task = await this.repo.update(id, {
      title: dto.title,
      description: dto.description === undefined ? undefined : dto.description || null,
      assignedToId: dto.assignedToId,
      priority: dto.priority,
      dueDate:
        dto.dueDate === undefined
          ? undefined
          : dto.dueDate === null
            ? null
            : parseDateOnly(dto.dueDate),
    });
    return toTaskResponse(task, todayUtc(this.now()));
  }

  async updateStatus(
    id: string,
    dto: UpdateTaskStatusDto,
    user: AuthUser,
  ): Promise<TaskResponseDto> {
    return this.repo.withLockedTask(id, async (current, tx) => {
      if (!current) throw new NotFoundException('Task not found');
      TaskAccessPolicy.assertCanAccess(current, user);
      TaskTransitionPolicy.assertTransition(user.role, current.status, dto.status);
      const task = await this.repo.update(
        id,
        {
          status: dto.status,
          completedAt: dto.status === TaskStatus.DONE ? this.now() : null,
        },
        tx,
      );
      return toTaskResponse(task, todayUtc(this.now()));
    });
  }

  async listComments(
    taskId: string,
    query: PaginationQueryDto,
    user: AuthUser,
  ): Promise<Paginated<TaskCommentResponseDto>> {
    await this.getAccessible(taskId, user);
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.repo.findComments(taskId, skip, take);
    return paginated(rows.map(toCommentResponse), total, query);
  }

  async addComment(
    taskId: string,
    dto: CreateTaskCommentDto,
    user: AuthUser,
  ): Promise<TaskCommentResponseDto> {
    return this.repo.withLockedTask(taskId, async (task, tx) => {
      if (!task) throw new NotFoundException('Task not found');
      TaskAccessPolicy.assertCanAccess(task, user);
      const comment = await this.repo.createComment(
        { taskId, userId: user.id, content: dto.content },
        tx,
      );
      return toCommentResponse(comment);
    });
  }

  private async getAccessible(id: string, user: AuthUser): Promise<Task> {
    const task = await this.repo.findPlain(id);
    if (!task) throw new NotFoundException('Task not found');
    TaskAccessPolicy.assertCanAccess(task, user);
    return task;
  }

  private async assertActiveAssignee(userId: string): Promise<void> {
    const assignee = await this.repo.findUser(userId);
    if (!assignee) throw new NotFoundException('Assignee not found');
    if (!assignee.isActive)
      throw new BadRequestException('Tasks can only be assigned to active users');
  }
}
