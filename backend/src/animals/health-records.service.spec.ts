import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AnimalGender, AnimalStatus, AnimalType, HealthRecord } from '@prisma/client';
import { parseDateOnly } from '../common/validation/date-only';
import { HealthRecordsRepository, AnimalTransaction } from './animals.repository';
import { AnimalsService } from './animals.service';
import { Animal } from './domain/animal';
import { HealthRecordsService } from './health-records.service';

const ANIMAL = '11111111-1111-4111-8111-111111111111';
const OTHER_ANIMAL = '22222222-2222-4222-8222-222222222222';
const RECORD = '33333333-3333-4333-8333-333333333333';

const animal = (status: AnimalStatus = AnimalStatus.SICK) =>
  Animal.fromPersistence({
    id: ANIMAL,
    tagNumber: 'TR-0001',
    name: null,
    type: AnimalType.SHEEP,
    birthDate: parseDateOnly('2025-01-01'),
    gender: AnimalGender.FEMALE,
    status,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  });

const record = (overrides: Partial<HealthRecord> = {}): HealthRecord => ({
  id: RECORD,
  animalId: ANIMAL,
  diagnosis: 'Foot rot',
  treatment: null,
  recordDate: parseDateOnly('2026-12-10'),
  notes: null,
  createdAt: new Date('2026-12-10T09:00:00Z'),
  updatedAt: new Date('2026-12-10T09:00:00Z'),
  ...overrides,
});

describe('HealthRecordsService', () => {
  const tx = {} as AnimalTransaction;
  let animals: { getDomainAnimal: jest.Mock; withLockedAnimal: AnimalsService['withLockedAnimal'] };
  let repo: jest.Mocked<HealthRecordsRepository>;
  let service: HealthRecordsService;

  beforeEach(() => {
    animals = {
      getDomainAnimal: jest.fn().mockResolvedValue(animal()),
      withLockedAnimal: async (id, work) => work(await animals.getDomainAnimal(id), tx),
    };
    repo = {
      findMany: jest.fn().mockResolvedValue([[record()], 1]),
      findForAnimal: jest.fn().mockResolvedValue(record()),
      create: jest.fn().mockResolvedValue(record()),
      update: jest.fn().mockResolvedValue(record()),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    service = new HealthRecordsService(animals as unknown as AnimalsService, repo);
    service.now = () => new Date('2026-12-13T10:00:00Z');
  });

  it('lists records of an existing animal with a date range', async () => {
    const res = await service.list(ANIMAL, { page: 1, limit: 20, from: '2026-01-01' });
    expect(repo.findMany).toHaveBeenCalledWith(
      ANIMAL,
      { from: parseDateOnly('2026-01-01'), to: undefined },
      0,
      20,
    );
    expect(res.items[0]).toMatchObject({ animalId: ANIMAL, recordDate: '2026-12-10' });
  });

  it('returns 404 when the parent animal does not exist', async () => {
    animals.getDomainAnimal.mockRejectedValue(new NotFoundException('Animal not found'));
    await expect(service.list(ANIMAL, { page: 1, limit: 20 })).rejects.toThrow(NotFoundException);
    expect(repo.findMany).not.toHaveBeenCalled();
  });

  it('creates a record and stores empty optional text as null', async () => {
    await service.create(ANIMAL, {
      diagnosis: 'Foot rot',
      treatment: '',
      recordDate: '2026-12-13',
    });
    expect(repo.create).toHaveBeenCalledWith(tx, ANIMAL, {
      diagnosis: 'Foot rot',
      treatment: null,
      recordDate: parseDateOnly('2026-12-13'),
      notes: null,
    });
  });

  it.each([['2026-12-14'], ['2024-12-31']])('rejects recordDate %s', async (recordDate) => {
    await expect(service.create(ANIMAL, { diagnosis: 'x', recordDate })).rejects.toThrow(
      BadRequestException,
    );
    expect(repo.create).not.toHaveBeenCalled();
  });

  it.each([[AnimalStatus.SOLD], [AnimalStatus.DECEASED]])(
    'blocks new records for a %s animal but allows corrections',
    async (status) => {
      animals.getDomainAnimal.mockResolvedValue(animal(status));
      await expect(
        service.create(ANIMAL, { diagnosis: 'x', recordDate: '2026-12-01' }),
      ).rejects.toThrow(ConflictException);
      expect(repo.create).not.toHaveBeenCalled();
      await service.update(ANIMAL, RECORD, { notes: 'x' });
      await service.remove(ANIMAL, RECORD);
      expect(repo.update).toHaveBeenCalled();
      expect(repo.delete).toHaveBeenCalledWith(tx, RECORD);
    },
  );

  it('enforces nested ownership: a record of another animal is 404', async () => {
    repo.findForAnimal.mockResolvedValue(null);
    await expect(service.update(OTHER_ANIMAL, RECORD, { notes: 'x' })).rejects.toThrow(
      'Health record not found for this animal',
    );
    await expect(service.remove(OTHER_ANIMAL, RECORD)).rejects.toThrow(NotFoundException);
    expect(repo.findForAnimal).toHaveBeenCalledWith(tx, OTHER_ANIMAL, RECORD);
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('validates a new recordDate on update and clears fields with null', async () => {
    await expect(service.update(ANIMAL, RECORD, { recordDate: '2027-01-01' })).rejects.toThrow(
      BadRequestException,
    );
    await service.update(ANIMAL, RECORD, { treatment: null });
    expect(repo.update).toHaveBeenCalledWith(tx, RECORD, {
      diagnosis: undefined,
      treatment: null,
      recordDate: undefined,
      notes: undefined,
    });
  });

  it('deletes a record of an active animal', async () => {
    await service.remove(ANIMAL, RECORD);
    expect(repo.delete).toHaveBeenCalledWith(tx, RECORD);
  });
});
