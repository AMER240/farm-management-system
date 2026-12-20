import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  AnimalGender,
  AnimalStatus,
  AnimalType,
  Prisma,
  ProductionRecord,
  ProductionUnit,
  ProductType,
} from '@prisma/client';
import { AnimalTransaction } from '../animals/animals.repository';
import { AnimalsService } from '../animals/animals.service';
import { Animal } from '../animals/domain/animal';
import { ProductionStrategyRegistry } from './domain/production-strategy.registry';
import { ProductionRepository } from './production.repository';
import { ProductionService } from './production.service';

const ANIMAL = '11111111-1111-4111-8111-111111111111';
const RECORD = '22222222-2222-4222-8222-222222222222';
const D = (v: string | number) => new Prisma.Decimal(v);
const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

function animal(type: AnimalType, status: AnimalStatus = AnimalStatus.ACTIVE): Animal {
  return Animal.fromPersistence({
    id: ANIMAL,
    tagNumber: 'TAG-1',
    name: null,
    type,
    birthDate: day('2025-03-01'),
    gender: AnimalGender.FEMALE,
    status,
    createdAt: new Date('2025-03-01T00:00:00.000Z'),
    updatedAt: new Date('2025-03-01T00:00:00.000Z'),
  });
}

const defined = (data: object): Partial<ProductionRecord> =>
  Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));

function record(overrides: Partial<ProductionRecord> = {}): ProductionRecord {
  return {
    id: RECORD,
    animalId: ANIMAL,
    productType: ProductType.MILK,
    quantity: D('10.5'),
    unit: ProductionUnit.LITER,
    recordDate: day('2026-12-10'),
    notes: null,
    createdAt: new Date('2026-12-10T08:00:00.000Z'),
    updatedAt: new Date('2026-12-10T08:00:00.000Z'),
    ...overrides,
  };
}

describe('ProductionService', () => {
  let repo: jest.Mocked<
    Pick<
      ProductionRepository,
      'findMany' | 'findForAnimal' | 'create' | 'update' | 'delete' | 'totals'
    >
  >;
  let animals: {
    getDomainAnimal: jest.Mock;
    withLockedAnimal: AnimalsService['withLockedAnimal'];
  };
  const tx = { tx: true } as unknown as AnimalTransaction;
  let service: ProductionService;

  beforeEach(() => {
    repo = {
      findMany: jest.fn(),
      findForAnimal: jest.fn(),
      create: jest.fn(async (_tx, data) => record(defined(data))),
      update: jest.fn(async (_tx, _id, data) => record(defined(data))),
      delete: jest.fn(),
      totals: jest.fn(),
    };
    animals = {
      getDomainAnimal: jest.fn(async () => animal(AnimalType.COW)),
      withLockedAnimal: jest.fn(async (id, work) => work(await animals.getDomainAnimal(id), tx)),
    };
    service = new ProductionService(
      repo as unknown as ProductionRepository,
      animals as unknown as AnimalsService,
      new ProductionStrategyRegistry(),
    );
    service.now = () => new Date('2026-12-13T15:00:00.000Z');
  });

  describe('create', () => {
    it('stores milk with the unit taken from the product', async () => {
      const res = await service.create(ANIMAL, {
        productType: ProductType.MILK,
        quantity: '12.25',
        recordDate: '2026-12-13',
        notes: '  ',
      });
      expect(animals.withLockedAnimal).toHaveBeenCalledWith(ANIMAL, expect.any(Function));
      expect(repo.create).toHaveBeenCalledWith(tx, {
        animalId: ANIMAL,
        productType: ProductType.MILK,
        unit: ProductionUnit.LITER,
        quantity: D('12.25'),
        recordDate: day('2026-12-13'),
        notes: null,
      });
      expect(res).toMatchObject({ quantity: '12.25', unit: 'LITER', recordDate: '2026-12-13' });
    });

    it('rejects milk from a chicken and eggs from a cow', async () => {
      animals.getDomainAnimal.mockResolvedValue(animal(AnimalType.CHICKEN));
      await expect(
        service.create(ANIMAL, { productType: 'MILK', quantity: '1', recordDate: '2026-12-12' }),
      ).rejects.toThrow(BadRequestException);
      animals.getDomainAnimal.mockResolvedValue(animal(AnimalType.COW));
      await expect(
        service.create(ANIMAL, { productType: 'EGGS', quantity: '1', recordDate: '2026-12-12' }),
      ).rejects.toThrow(BadRequestException);
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('rejects fractional eggs and a mismatched unit', async () => {
      animals.getDomainAnimal.mockResolvedValue(animal(AnimalType.CHICKEN));
      await expect(
        service.create(ANIMAL, { productType: 'EGGS', quantity: '2.5', recordDate: '2026-12-12' }),
      ).rejects.toThrow(/whole number/);
      await expect(
        service.create(ANIMAL, {
          productType: 'EGGS',
          quantity: '2',
          unit: 'LITER',
          recordDate: '2026-12-12',
        }),
      ).rejects.toThrow(/measured in PIECE/);
    });

    it('rejects a future date (UTC) and a date before birth', async () => {
      await expect(
        service.create(ANIMAL, { productType: 'MILK', quantity: '1', recordDate: '2026-12-14' }),
      ).rejects.toThrow(/future/);
      await expect(
        service.create(ANIMAL, { productType: 'MILK', quantity: '1', recordDate: '2025-02-28' }),
      ).rejects.toThrow(/birthDate/);
    });

    it.each([AnimalStatus.SOLD, AnimalStatus.DECEASED])(
      'rejects production for a %s animal with 409',
      async (status) => {
        animals.getDomainAnimal.mockResolvedValue(animal(AnimalType.COW, status));
        await expect(
          service.create(ANIMAL, { productType: 'MILK', quantity: '1', recordDate: '2026-12-12' }),
        ).rejects.toThrow(ConflictException);
      },
    );

    it('propagates 404 for an unknown animal', async () => {
      animals.getDomainAnimal.mockRejectedValue(new NotFoundException('Animal not found'));
      await expect(
        service.create(ANIMAL, { productType: 'MILK', quantity: '1', recordDate: '2026-12-12' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('re-validates the merged record', async () => {
      repo.findForAnimal.mockResolvedValue(record());
      await expect(service.update(ANIMAL, RECORD, { recordDate: '2027-01-01' })).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.update(ANIMAL, RECORD, { productType: 'EGGS' })).rejects.toThrow(
        /COW animals do not produce EGGS/,
      );
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('allows corrections for an archived animal and only writes changed fields', async () => {
      animals.getDomainAnimal.mockResolvedValue(animal(AnimalType.COW, AnimalStatus.SOLD));
      repo.findForAnimal.mockResolvedValue(record());
      await service.update(ANIMAL, RECORD, { quantity: '9', notes: null });
      expect(repo.update).toHaveBeenCalledWith(tx, RECORD, {
        productType: ProductType.MILK,
        unit: ProductionUnit.LITER,
        quantity: D(9),
        recordDate: undefined,
        notes: null,
      });
    });

    it('404s for a record of another animal', async () => {
      repo.findForAnimal.mockResolvedValue(null);
      await expect(service.update(ANIMAL, RECORD, { quantity: '1' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  it('deletes only a record of the given animal', async () => {
    repo.findForAnimal.mockResolvedValue(null);
    await expect(service.remove(ANIMAL, RECORD)).rejects.toThrow(NotFoundException);
    repo.findForAnimal.mockResolvedValue(record());
    await service.remove(ANIMAL, RECORD);
    expect(repo.findForAnimal).toHaveBeenLastCalledWith(ANIMAL, RECORD, tx);
    expect(repo.delete).toHaveBeenCalledWith(tx, RECORD);
  });

  it('lists with filters and the shared pagination envelope', async () => {
    repo.findMany.mockResolvedValue([[record()], 1]);
    const res = await service.list(ANIMAL, {
      page: 2,
      limit: 5,
      productType: 'MILK',
      from: '2026-12-01',
      to: '2026-12-10',
    });
    expect(repo.findMany).toHaveBeenCalledWith(
      {
        animalId: ANIMAL,
        productType: 'MILK',
        recordDate: { gte: day('2026-12-01'), lte: day('2026-12-10') },
      },
      5,
      5,
    );
    expect(res).toMatchObject({ total: 1, page: 2, limit: 5 });
    expect(res.items[0]).toMatchObject({ id: RECORD, quantity: '10.5', notes: null });
  });

  it('summarises per product and unit as decimal strings', async () => {
    repo.totals.mockResolvedValue([
      { productType: 'MILK', unit: 'LITER', quantity: D('20.75'), records: 3 },
    ]);
    await expect(service.summary(ANIMAL, {})).resolves.toEqual({
      animalId: ANIMAL,
      totals: [{ productType: 'MILK', unit: 'LITER', quantity: '20.75', records: 3 }],
    });
  });
});
