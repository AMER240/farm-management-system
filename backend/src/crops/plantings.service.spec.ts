import { ConflictException, NotFoundException } from '@nestjs/common';
import { Planting, PlantingStatus, Prisma } from '@prisma/client';
import { parseDateOnly } from '../common/validation/date-only';
import { PrismaService } from '../prisma/prisma.service';
import { CropTypesRepository } from './crop-types.repository';
import { FieldsRepository } from './fields.repository';
import { PlantingsRepository } from './plantings.repository';
import { PlantingsService } from './plantings.service';

const FIELD = '11111111-1111-4111-8111-111111111111';
const CROP = '22222222-2222-4222-8222-222222222222';
const PLANTING = '33333333-3333-4333-8333-333333333333';

function planting(overrides: Partial<Planting> = {}): Planting {
  return {
    id: PLANTING,
    fieldId: FIELD,
    cropTypeId: CROP,
    plantingDate: parseDateOnly('2026-03-01'),
    expectedHarvestDate: parseDateOnly('2026-06-29'),
    status: PlantingStatus.GROWING,
    notes: null,
    createdAt: new Date('2026-03-01T08:00:00Z'),
    updatedAt: new Date('2026-03-01T08:00:00Z'),
    ...overrides,
  };
}

const withRefs = (p: Planting) => ({
  ...p,
  field: { id: FIELD, name: 'North' },
  cropType: { id: CROP, name: 'Wheat' },
  _count: { harvests: 0 },
});

describe('PlantingsService', () => {
  let service: PlantingsService;
  let plantings: jest.Mocked<PlantingsRepository>;
  let fields: jest.Mocked<FieldsRepository>;
  let cropTypes: jest.Mocked<CropTypesRepository>;
  const tx = {} as Prisma.TransactionClient;

  beforeEach(() => {
    const prisma = {
      $transaction: jest.fn((fn: (t: Prisma.TransactionClient) => unknown) => fn(tx)),
    } as unknown as PrismaService;
    plantings = {
      findActiveOnField: jest.fn().mockResolvedValue(null),
      previousCycleBound: jest.fn().mockResolvedValue(null),
      create: jest.fn((_tx, data) =>
        Promise.resolve(withRefs(planting({ ...data, status: PlantingStatus.PLANTED }))),
      ),
      findPlain: jest.fn().mockResolvedValue(planting()),
      hasNextPlanting: jest.fn().mockResolvedValue(false),
      update: jest.fn().mockResolvedValue(withRefs(planting())),
      createHarvest: jest.fn((_tx, data) =>
        Promise.resolve({ id: 'h1', createdAt: new Date(), notes: null, ...data }),
      ),
      harvestTotals: jest.fn().mockResolvedValue(new Map()),
    } as unknown as jest.Mocked<PlantingsRepository>;
    fields = {
      lockForUpdate: jest.fn().mockResolvedValue({ id: FIELD, archivedAt: null }),
    } as unknown as jest.Mocked<FieldsRepository>;
    cropTypes = {
      lock: jest.fn().mockResolvedValue({
        id: CROP,
        name: 'Wheat',
        expectedGrowthDays: 120,
        archivedAt: null,
      }),
    } as unknown as jest.Mocked<CropTypesRepository>;
    service = new PlantingsService(prisma, plantings, fields, cropTypes);
  });

  describe('create', () => {
    const dto = { fieldId: FIELD, cropTypeId: CROP, plantingDate: '2026-03-01' };

    it('computes expectedHarvestDate from the crop growth days', async () => {
      const res = await service.create(dto);
      expect(res.expectedHarvestDate).toBe('2026-06-29');
      expect(res.status).toBe(PlantingStatus.PLANTED);
    });

    it('returns 404 for an unknown field (FK)', async () => {
      fields.lockForUpdate.mockResolvedValue(null);
      await expect(service.create(dto)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns 404 for an unknown crop type (FK)', async () => {
      cropTypes.lock.mockResolvedValue(null);
      await expect(service.create(dto)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects an archived field with 409', async () => {
      fields.lockForUpdate.mockResolvedValue({ id: FIELD, archivedAt: new Date() });
      await expect(service.create(dto)).rejects.toThrow('Field is archived');
      expect(plantings.create).not.toHaveBeenCalled();
    });

    it('rejects an archived crop type with 409 and share-locks the crop type', async () => {
      cropTypes.lock.mockResolvedValue({
        id: CROP,
        name: 'Wheat',
        expectedGrowthDays: 120,
        archivedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
      expect(cropTypes.lock).toHaveBeenCalledWith(tx, CROP, 'share');
      expect(plantings.create).not.toHaveBeenCalled();
    });

    it('rejects a second active planting on the same field with 409', async () => {
      plantings.findActiveOnField.mockResolvedValue(planting());
      await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
      expect(plantings.create).not.toHaveBeenCalled();
    });

    it('maps a unique index violation (concurrent create) to 409', async () => {
      plantings.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('unique', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects a planting that starts before the previous cycle ended', async () => {
      plantings.previousCycleBound.mockResolvedValue(parseDateOnly('2026-03-05'));
      await expect(service.create(dto)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('createHarvest', () => {
    const now = new Date('2026-07-15T12:00:00Z');

    it('first harvest closes the cycle (status HARVESTED)', async () => {
      await service.createHarvest(PLANTING, { quantity: '100.5', harvestDate: '2026-07-10' }, now);
      expect(plantings.update).toHaveBeenCalledWith(tx, PLANTING, {
        status: PlantingStatus.HARVESTED,
      });
      expect(plantings.createHarvest).toHaveBeenCalled();
    });

    it('extra harvest on a closed cycle does not change the status', async () => {
      plantings.findPlain.mockResolvedValue(planting({ status: PlantingStatus.HARVESTED }));
      await service.createHarvest(PLANTING, { quantity: '1', harvestDate: '2026-07-12' }, now);
      expect(plantings.update).not.toHaveBeenCalled();
    });

    it('rejects harvests after the next planting exists', async () => {
      plantings.findPlain.mockResolvedValue(planting({ status: PlantingStatus.HARVESTED }));
      plantings.hasNextPlanting.mockResolvedValue(true);
      await expect(
        service.createHarvest(PLANTING, { quantity: '1', harvestDate: '2026-07-12' }, now),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects harvests on cancelled plantings', async () => {
      plantings.findPlain.mockResolvedValue(planting({ status: PlantingStatus.CANCELLED }));
      await expect(
        service.createHarvest(PLANTING, { quantity: '1', harvestDate: '2026-07-12' }, now),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(plantings.createHarvest).not.toHaveBeenCalled();
    });

    it('rejects harvests on an archived field with 409', async () => {
      plantings.findPlain.mockResolvedValue(planting({ status: PlantingStatus.HARVESTED }));
      fields.lockForUpdate.mockResolvedValue({ id: FIELD, archivedAt: new Date() });
      await expect(
        service.createHarvest(PLANTING, { quantity: '1', harvestDate: '2026-07-12' }, now),
      ).rejects.toThrow('Field is archived');
      expect(plantings.createHarvest).not.toHaveBeenCalled();
    });

    it('returns 404 for an unknown planting', async () => {
      plantings.findPlain.mockResolvedValue(null);
      await expect(
        service.createHarvest(PLANTING, { quantity: '1', harvestDate: '2026-07-12' }, now),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
