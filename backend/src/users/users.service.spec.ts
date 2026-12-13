import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const now = new Date('2026-12-01T00:00:00Z');

const profile = (overrides: object = {}) => ({
  id: ADMIN_ID,
  fullName: 'Demo Admin',
  email: 'admin@farm.local',
  role: Role.ADMIN,
  isActive: true,
  createdAt: now,
  updatedAt: now,
  ...overrides,
});

describe('UsersRepository.update (last active ADMIN protection)', () => {
  const tx = {
    $executeRaw: jest.fn(),
    user: { findUnique: jest.fn(), count: jest.fn(), update: jest.fn() },
  };
  const prisma = {
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const repo = new UsersRepository(prisma);

  beforeEach(() => {
    jest.resetAllMocks();
    tx.user.update.mockImplementation(({ data }: { data: object }) => profile(data));
  });

  it('locks the user table before checking the admin count', async () => {
    tx.user.findUnique.mockResolvedValue(profile());
    tx.user.count.mockResolvedValue(2);
    await repo.update(ADMIN_ID, { isActive: false });
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.user.count.mock.invocationCallOrder[0],
    );
  });

  it.each([
    ['deactivating', { isActive: false }],
    ['demoting', { role: Role.MANAGER }],
  ])('refuses %s the only active ADMIN', async (_case, data) => {
    tx.user.findUnique.mockResolvedValue(profile());
    tx.user.count.mockResolvedValue(1);
    await expect(repo.update(ADMIN_ID, data)).rejects.toThrow(ConflictException);
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('allows deactivating an ADMIN when another active ADMIN remains', async () => {
    tx.user.findUnique.mockResolvedValue(profile());
    tx.user.count.mockResolvedValue(2);
    await expect(repo.update(ADMIN_ID, { isActive: false })).resolves.toMatchObject({
      isActive: false,
    });
  });

  it('skips the admin check for edits that keep the ADMIN active', async () => {
    tx.user.findUnique.mockResolvedValue(profile());
    await repo.update(ADMIN_ID, { fullName: 'Renamed', role: Role.ADMIN, isActive: true });
    expect(tx.user.count).not.toHaveBeenCalled();
  });

  it('skips the admin check for non-admin users', async () => {
    tx.user.findUnique.mockResolvedValue(profile({ role: Role.WORKER }));
    await repo.update(ADMIN_ID, { isActive: false });
    expect(tx.user.count).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown user', async () => {
    tx.user.findUnique.mockResolvedValue(null);
    await expect(repo.update(ADMIN_ID, { isActive: false })).rejects.toThrow(NotFoundException);
  });
});

describe('UsersService', () => {
  const repo = {
    create: jest.fn(),
    update: jest.fn(),
    findById: jest.fn(),
  };
  const service = new UsersService(repo as unknown as UsersRepository);
  const uniqueViolation = new Prisma.PrismaClientKnownRequestError('duplicate', {
    code: 'P2002',
    clientVersion: 'test',
  });

  beforeEach(() => jest.resetAllMocks());

  it('hashes the password and never returns it', async () => {
    repo.create.mockImplementation(({ passwordHash }: { passwordHash: string }) => {
      expect(passwordHash.startsWith('$argon2id$')).toBe(true);
      return profile({ role: Role.WORKER });
    });
    const created = await service.create({
      name: 'Demo Admin',
      email: 'admin@farm.local',
      password: 'demo-password',
      role: Role.WORKER,
    });
    expect(created).not.toHaveProperty('passwordHash');
    expect(created).toMatchObject({ name: 'Demo Admin', active: true });
  });

  it('maps duplicate emails to 409 on create and update', async () => {
    repo.create.mockRejectedValue(uniqueViolation);
    repo.update.mockRejectedValue(uniqueViolation);
    const dto = { name: 'x', email: 'a@b.co', password: 'long-enough', role: Role.WORKER };
    await expect(service.create(dto)).rejects.toThrow(ConflictException);
    await expect(service.update(ADMIN_ID, { email: 'a@b.co' })).rejects.toThrow(
      'Email is already in use',
    );
  });

  it('passes through last-admin conflicts and not-found errors', async () => {
    repo.update.mockRejectedValueOnce(
      new ConflictException('At least one active ADMIN is required'),
    );
    await expect(service.update(ADMIN_ID, { active: false })).rejects.toThrow(
      'At least one active ADMIN is required',
    );
    repo.findById.mockResolvedValue(null);
    await expect(service.get(ADMIN_ID)).rejects.toThrow(NotFoundException);
  });
});
