import { Injectable } from '@nestjs/common';
import { Prisma, Task, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CommentWithUser, TaskWithRefs } from './tasks.mapper';

const taskRefs = {
  assignedTo: { select: { id: true, fullName: true } },
  createdBy: { select: { id: true, fullName: true } },
  _count: { select: { comments: true } },
} satisfies Prisma.TaskInclude;

const commentRefs = {
  user: { select: { id: true, fullName: true } },
} satisfies Prisma.TaskCommentInclude;

@Injectable()
export class TasksRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany(
    where: Prisma.TaskWhereInput,
    skip: number,
    take: number,
  ): Promise<[TaskWithRefs[], number]> {
    return this.prisma.$transaction([
      this.prisma.task.findMany({
        where,
        include: taskRefs,
        orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.task.count({ where }),
    ]);
  }

  findById(id: string): Promise<TaskWithRefs | null> {
    return this.prisma.task.findUnique({ where: { id }, include: taskRefs });
  }

  findPlain(id: string): Promise<Task | null> {
    return this.prisma.task.findUnique({ where: { id } });
  }

  create(data: Prisma.TaskUncheckedCreateInput): Promise<TaskWithRefs> {
    return this.prisma.task.create({ data, include: taskRefs });
  }

  update(id: string, data: Prisma.TaskUncheckedUpdateInput): Promise<TaskWithRefs> {
    return this.prisma.task.update({ where: { id }, data, include: taskRefs });
  }

  /**
   * Compare-and-set status update: succeeds only if the status is still the one
   * the transition was validated against (protects against concurrent changes).
   */
  async updateStatusIf(
    id: string,
    expected: Task['status'],
    data: Prisma.TaskUncheckedUpdateInput,
  ): Promise<boolean> {
    const res = await this.prisma.task.updateMany({ where: { id, status: expected }, data });
    return res.count === 1;
  }

  findUser(id: string): Promise<Pick<User, 'id' | 'isActive'> | null> {
    return this.prisma.user.findUnique({ where: { id }, select: { id: true, isActive: true } });
  }

  findComments(taskId: string, skip: number, take: number): Promise<[CommentWithUser[], number]> {
    const where = { taskId };
    return this.prisma.$transaction([
      this.prisma.taskComment.findMany({
        where,
        include: commentRefs,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.taskComment.count({ where }),
    ]);
  }

  createComment(data: Prisma.TaskCommentUncheckedCreateInput): Promise<CommentWithUser> {
    return this.prisma.taskComment.create({ data, include: commentRefs });
  }
}
