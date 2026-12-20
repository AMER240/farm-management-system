import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role, Task, TaskPriority, TaskStatus } from '@prisma/client';
import { parseDateOnly } from '../common/validation/date-only';
import { TaskAccessPolicy } from './domain/task-access.policy';
import { TaskTransitionPolicy } from './domain/task-transition.strategy';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

const TASK = '66666666-6666-4666-8666-666666666666';
const worker = { id: '77777777-7777-4777-8777-777777777777', role: Role.WORKER };
const otherWorker = { id: '88888888-8888-4888-8888-888888888888', role: Role.WORKER };
const manager = { id: '99999999-9999-4999-8999-999999999999', role: Role.MANAGER };

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: TASK,
    title: 'Fix pump',
    description: null,
    assignedToId: worker.id,
    createdById: manager.id,
    status: TaskStatus.TODO,
    priority: TaskPriority.MEDIUM,
    dueDate: null,
    completedAt: null,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

const withRefs = (t: Task) => ({
  ...t,
  assignedTo: { id: t.assignedToId, fullName: 'Worker' },
  createdBy: { id: t.createdById, fullName: 'Manager' },
  _count: { comments: 0 },
});

describe('TaskTransitionPolicy (strategy per role)', () => {
  it.each([
    [TaskStatus.TODO, TaskStatus.IN_PROGRESS],
    [TaskStatus.IN_PROGRESS, TaskStatus.DONE],
  ])('worker may move %s -> %s', (from, to) => {
    expect(() => TaskTransitionPolicy.assertTransition(Role.WORKER, from, to)).not.toThrow();
  });

  it.each([
    [TaskStatus.TODO, TaskStatus.DONE],
    [TaskStatus.DONE, TaskStatus.TODO],
    [TaskStatus.IN_PROGRESS, TaskStatus.TODO],
  ])('worker may not move %s -> %s', (from, to) => {
    expect(() => TaskTransitionPolicy.assertTransition(Role.WORKER, from, to)).toThrow(
      ConflictException,
    );
  });

  it.each([
    [TaskStatus.DONE, TaskStatus.TODO],
    [TaskStatus.DONE, TaskStatus.IN_PROGRESS],
    [TaskStatus.IN_PROGRESS, TaskStatus.TODO],
  ])('manager may reopen %s -> %s', (from, to) => {
    expect(() => TaskTransitionPolicy.assertTransition(Role.MANAGER, from, to)).not.toThrow();
    expect(() => TaskTransitionPolicy.assertTransition(Role.ADMIN, from, to)).not.toThrow();
  });

  it('nobody skips TODO -> DONE and same-status changes are rejected', () => {
    expect(() =>
      TaskTransitionPolicy.assertTransition(Role.ADMIN, TaskStatus.TODO, TaskStatus.DONE),
    ).toThrow(ConflictException);
    expect(() =>
      TaskTransitionPolicy.assertTransition(Role.ADMIN, TaskStatus.TODO, TaskStatus.TODO),
    ).toThrow(ConflictException);
  });
});

describe('TaskAccessPolicy.isOverdue', () => {
  const today = parseDateOnly('2026-12-06');
  it('is overdue only when due before today and not done', () => {
    expect(
      TaskAccessPolicy.isOverdue(
        { dueDate: parseDateOnly('2026-12-05'), status: TaskStatus.TODO },
        today,
      ),
    ).toBe(true);
    expect(
      TaskAccessPolicy.isOverdue(
        { dueDate: parseDateOnly('2026-12-06'), status: TaskStatus.TODO },
        today,
      ),
    ).toBe(false);
    expect(
      TaskAccessPolicy.isOverdue(
        { dueDate: parseDateOnly('2026-12-05'), status: TaskStatus.DONE },
        today,
      ),
    ).toBe(false);
    expect(TaskAccessPolicy.isOverdue({ dueDate: null, status: TaskStatus.TODO }, today)).toBe(
      false,
    );
  });
});

describe('TasksService', () => {
  let service: TasksService;
  let repo: jest.Mocked<TasksRepository>;

  beforeEach(() => {
    repo = {
      findMany: jest.fn().mockResolvedValue([[], 0]),
      findById: jest.fn().mockResolvedValue(withRefs(task())),
      findPlain: jest.fn().mockResolvedValue(task()),
      create: jest.fn((data) => Promise.resolve(withRefs(task(data)))),
      update: jest.fn().mockResolvedValue(withRefs(task())),
      withLockedTask: jest.fn(async (id, work) => work(await repo.findPlain(id), {})),
      findUser: jest.fn().mockResolvedValue({ id: worker.id, isActive: true }),
      findComments: jest.fn().mockResolvedValue([[], 0]),
      createComment: jest.fn((data) =>
        Promise.resolve({
          id: 'c1',
          createdAt: new Date(),
          user: { id: data.userId, fullName: 'W' },
          ...data,
        }),
      ),
    } as unknown as jest.Mocked<TasksRepository>;
    service = new TasksService(repo);
    service.now = () => new Date('2026-12-06T10:00:00Z');
  });

  it('forces workers to their own tasks when listing', async () => {
    await service.list({ page: 1, limit: 20, assignedToId: otherWorker.id }, worker);
    expect(repo.findMany.mock.calls[0][0]).toMatchObject({ assignedToId: worker.id });
  });

  it('lets managers filter by assignee', async () => {
    await service.list({ page: 1, limit: 20, assignedToId: otherWorker.id }, manager);
    expect(repo.findMany.mock.calls[0][0]).toMatchObject({ assignedToId: otherWorker.id });
  });

  it('builds the overdue filter from today (UTC)', async () => {
    await service.list({ page: 1, limit: 20, overdue: true }, manager);
    expect(repo.findMany.mock.calls[0][0].AND).toContainEqual({
      dueDate: { lt: parseDateOnly('2026-12-06') },
      status: { not: TaskStatus.DONE },
    });
  });

  it('returns 403 when a worker reads somebody else’s task', async () => {
    await expect(service.get(TASK, otherWorker)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns 404 for unknown tasks', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.get(TASK, manager)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects inactive assignees (400) and unknown assignees (404)', async () => {
    const dto = { title: 'x', assignedToId: worker.id };
    repo.findUser.mockResolvedValueOnce({ id: worker.id, isActive: false });
    await expect(service.create(dto, manager)).rejects.toBeInstanceOf(BadRequestException);
    repo.findUser.mockResolvedValueOnce(null);
    await expect(service.create(dto, manager)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a due date in the past', async () => {
    await expect(
      service.create({ title: 'x', assignedToId: worker.id, dueDate: '2026-12-05' }, manager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('records createdById from the authenticated user', async () => {
    await service.create({ title: 'x', assignedToId: worker.id }, manager);
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ createdById: manager.id }));
  });

  it('lets the assignee move their task forward and sets completedAt on DONE', async () => {
    repo.findPlain.mockResolvedValue(task({ status: TaskStatus.IN_PROGRESS }));
    await service.updateStatus(TASK, { status: TaskStatus.DONE }, worker);
    expect(repo.update).toHaveBeenCalledWith(
      TASK,
      {
        status: TaskStatus.DONE,
        completedAt: new Date('2026-12-06T10:00:00Z'),
      },
      {},
    );
  });

  it('forbids status changes on tasks of other workers', async () => {
    await expect(
      service.updateStatus(TASK, { status: TaskStatus.IN_PROGRESS }, otherWorker),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns 409 when the status changed concurrently', async () => {
    repo.findPlain.mockResolvedValue(task({ status: TaskStatus.IN_PROGRESS }));
    await expect(
      service.updateStatus(TASK, { status: TaskStatus.IN_PROGRESS }, worker),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('only lets workers comment on their own tasks', async () => {
    await expect(service.addComment(TASK, { content: 'hi' }, otherWorker)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const c = await service.addComment(TASK, { content: 'hi' }, worker);
    expect(c.user.id).toBe(worker.id);
  });
});
