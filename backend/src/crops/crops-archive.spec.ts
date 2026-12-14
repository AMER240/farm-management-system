import { ConflictException, NotFoundException } from '@nestjs/common';
import { CropType, Prisma } from '@prisma/client';
import { ArchivedFilter } from '../common/archive/archive';
import { PrismaService } from '../prisma/prisma.service';
import { CropTypesRepository } from './crop-types.repository';
import { CropTypesService } from './crop-types.service';
import { FieldWithActive } from './crops.mapper';
import { PlantingPolicy } from './domain/planting-policy';
import { FieldsRepository } from './fields.repository';
import { FieldsService } from './fields.service';
import { PlantingsRepository } from './plantings.repository';

const FIELD = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CROP = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NOW = new Date('2026-12-14T08:00:00Z');
const tx = {} as Prisma.TransactionClient;
const prisma = {
  $transaction: jest.fn((fn: (t: Prisma.TransactionClient) => unknown) => fn(tx)),
} as unknown as PrismaService;

const field = (archivedAt: Date | null = null): FieldWithActive => ({
  id: FIELD,
  name: 'North',
  area: new Prisma.Decimal('1.5'),
  location: null,
  archivedAt,
  createdAt: NOW,
  updatedAt: NOW,
  plantings: [],
});

const cropType = (archivedAt: Date | null = null): CropType => ({
  id: CROP,
  name: 'Wheat',
  expectedGrowthDays: 120,
  archivedAt,
  createdAt: NOW,
  updatedAt: NOW,
});

describe('PlantingPolicy.assertFieldCanBeArchived', () => {
  it('blocks archiving a field with a running cycle', () => {
    expect(() => PlantingPolicy.assertFieldCanBeArchived(true)).toThrow(ConflictException);
    expect(() => PlantingPolicy.assertFieldCanBeArchived(false)).not.toThrow();
  });
});

describe('FieldsService archive lifecycle', () => {
  let fields: jest.Mocked<FieldsRepository>;
  let plantings: jest.Mocked<PlantingsRepository>;
  let service: FieldsService;

  beforeEach(() => {
    fields = {
      findMany: jest.fn().mockResolvedValue([[], 0]),
      findById: jest.fn().mockResolvedValue(field()),
      lockForUpdate: jest.fn().mockResolvedValue({ id: FIELD, archivedAt: null }),
      setArchivedAt: jest.fn((_tx, _id, at: Date | null) => Promise.resolve(field(at))),
    } as unknown as jest.Mocked<FieldsRepository>;
    plantings = {
      findActiveOnField: jest.fn().mockResolvedValue(null),
    } as unknown as jest.Mocked<PlantingsRepository>;
    service = new FieldsService(prisma, fields, plantings);
    service.now = () => NOW;
  });

  it('hides archived fields by default and can list them on request', async () => {
    await service.list({ page: 1, limit: 20 });
    expect(fields.findMany).toHaveBeenLastCalledWith({ archivedAt: null }, 0, 20);
    await service.list({ page: 1, limit: 20, archived: ArchivedFilter.ARCHIVED, search: 'no' });
    expect(fields.findMany).toHaveBeenLastCalledWith(
      { archivedAt: { not: null }, name: { contains: 'no', mode: 'insensitive' } },
      0,
      20,
    );
    await service.list({ page: 1, limit: 20, archived: ArchivedFilter.ALL });
    expect(fields.findMany).toHaveBeenLastCalledWith({}, 0, 20);
  });

  it('archives under the field lock', async () => {
    const res = await service.archive(FIELD);
    expect(fields.lockForUpdate).toHaveBeenCalledWith(tx, FIELD);
    expect(fields.setArchivedAt).toHaveBeenCalledWith(tx, FIELD, NOW);
    expect(res).toMatchObject({ id: FIELD, isArchived: true, archivedAt: NOW.toISOString() });
  });

  it('refuses to archive a field with an active planting (409)', async () => {
    plantings.findActiveOnField.mockResolvedValue({ id: 'p' } as never);
    await expect(service.archive(FIELD)).rejects.toBeInstanceOf(ConflictException);
    expect(fields.setArchivedAt).not.toHaveBeenCalled();
  });

  it('is idempotent and restores', async () => {
    fields.lockForUpdate.mockResolvedValue({ id: FIELD, archivedAt: NOW });
    fields.findById.mockResolvedValue(field(NOW));
    await service.archive(FIELD);
    expect(fields.setArchivedAt).not.toHaveBeenCalled();
    await service.restore(FIELD);
    expect(fields.setArchivedAt).toHaveBeenCalledWith(tx, FIELD, null);
  });

  it('returns 404 for an unknown field', async () => {
    fields.lockForUpdate.mockResolvedValue(null);
    await expect(service.archive(FIELD)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.restore(FIELD)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('CropTypesService archive lifecycle', () => {
  let repo: jest.Mocked<CropTypesRepository>;
  let service: CropTypesService;

  beforeEach(() => {
    repo = {
      findMany: jest.fn().mockResolvedValue([[], 0]),
      findById: jest.fn().mockResolvedValue(cropType()),
      lock: jest.fn().mockResolvedValue(cropType()),
      setArchivedAt: jest.fn((_tx, _id, at: Date | null) => Promise.resolve(cropType(at))),
    } as unknown as jest.Mocked<CropTypesRepository>;
    service = new CropTypesService(prisma, repo);
    service.now = () => NOW;
  });

  it('hides archived crop types by default', async () => {
    await service.list({ page: 1, limit: 20 });
    expect(repo.findMany).toHaveBeenCalledWith({ archivedAt: null }, 0, 20);
  });

  it('archives with an exclusive lock and keeps the first timestamp', async () => {
    const res = await service.archive(CROP);
    expect(repo.lock).toHaveBeenCalledWith(tx, CROP, 'update');
    expect(res).toMatchObject({ isArchived: true, archivedAt: NOW.toISOString() });

    repo.setArchivedAt.mockClear();
    const first = new Date('2026-12-01T00:00:00Z');
    repo.lock.mockResolvedValue(cropType(first));
    expect((await service.archive(CROP)).archivedAt).toBe(first.toISOString());
    expect(repo.setArchivedAt).not.toHaveBeenCalled();
  });

  it('restores and reads archived crop types by id', async () => {
    repo.lock.mockResolvedValue(cropType(NOW));
    expect((await service.restore(CROP)).isArchived).toBe(false);
    repo.findById.mockResolvedValue(cropType(NOW));
    expect((await service.get(CROP)).isArchived).toBe(true);
    repo.findById.mockResolvedValue(null);
    await expect(service.get(CROP)).rejects.toBeInstanceOf(NotFoundException);
  });
});
