import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  Animal as AnimalRow,
  AnimalGender,
  AnimalStatus,
  AnimalType,
  Prisma,
} from '@prisma/client';
import { parseDateOnly } from '../common/validation/date-only';
import { AnimalsRepository, AnimalTransaction } from './animals.repository';
import { AnimalsService } from './animals.service';

const ID = '11111111-1111-4111-8111-111111111111';

function row(overrides: Partial<AnimalRow> = {}): AnimalRow {
  return {
    id: ID,
    tagNumber: 'TR-0001',
    name: null,
    type: AnimalType.COW,
    birthDate: parseDateOnly('2024-03-01'),
    gender: AnimalGender.FEMALE,
    status: AnimalStatus.ACTIVE,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });

describe('AnimalsService', () => {
  let repo: jest.Mocked<AnimalsRepository>;
  let service: AnimalsService;
  const tx = {} as AnimalTransaction;

  beforeEach(() => {
    repo = {
      withAnimalLock: jest.fn(),
      findMany: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      updateIfStatus: jest.fn(),
      earliestRecordDate: jest.fn().mockResolvedValue(null),
      hasProductionRecords: jest.fn().mockResolvedValue(false),
    };
    repo.withAnimalLock.mockImplementation((_id, work) => work(tx));
    service = new AnimalsService(repo);
    service.now = () => new Date('2026-12-13T10:00:00Z');
  });

  it('lists with filters and the shared pagination envelope', async () => {
    repo.findMany.mockResolvedValue([[row()], 41]);
    const res = await service.list({ page: 3, limit: 20, type: AnimalType.COW, tag: 'tr' });
    expect(repo.findMany).toHaveBeenCalledWith(
      { type: AnimalType.COW, status: undefined, tag: 'tr' },
      40,
      20,
    );
    expect(res).toMatchObject({ total: 41, page: 3, limit: 20 });
    expect(res.items[0]).toMatchObject({ tagNumber: 'TR-0001', birthDate: '2024-03-01' });
    expect(res.items[0].isArchived).toBe(false);
  });

  it('returns 404 for an unknown animal', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.get(ID)).rejects.toThrow(NotFoundException);
  });

  it('creates an animal and stores an empty name as null', async () => {
    repo.create.mockResolvedValue(row());
    await service.create({
      tagNumber: 'TR-0001',
      name: '',
      type: AnimalType.COW,
      birthDate: '2024-03-01',
      gender: AnimalGender.FEMALE,
    });
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ name: null }));
  });

  it('rejects a future birth date before touching the database', async () => {
    await expect(
      service.create({
        tagNumber: 'TR-9',
        type: AnimalType.GOAT,
        birthDate: '2026-12-14',
        gender: AnimalGender.MALE,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('maps a duplicate tag to 409', async () => {
    repo.create.mockRejectedValue(uniqueViolation());
    await expect(
      service.create({
        tagNumber: 'TR-0001',
        type: AnimalType.COW,
        birthDate: '2024-03-01',
        gender: AnimalGender.FEMALE,
      }),
    ).rejects.toThrow('An animal with this tagNumber already exists');
  });

  it('changes status with a compare-and-set on the previous status', async () => {
    repo.findById.mockResolvedValue(row());
    repo.updateIfStatus.mockResolvedValue(row({ status: AnimalStatus.SICK }));
    const res = await service.update(ID, { status: AnimalStatus.SICK });
    expect(repo.updateIfStatus).toHaveBeenCalledWith(
      tx,
      ID,
      AnimalStatus.ACTIVE,
      expect.objectContaining({ status: AnimalStatus.SICK }),
    );
    expect(res.status).toBe(AnimalStatus.SICK);
  });

  it('returns 409 when the status changed concurrently', async () => {
    repo.findById.mockResolvedValue(row());
    repo.updateIfStatus.mockResolvedValue(null);
    await expect(service.update(ID, { status: AnimalStatus.SOLD })).rejects.toThrow(
      ConflictException,
    );
  });

  it('rejects any change to an archived animal', async () => {
    repo.findById.mockResolvedValue(row({ status: AnimalStatus.DECEASED }));
    await expect(service.update(ID, { status: AnimalStatus.ACTIVE })).rejects.toThrow(
      ConflictException,
    );
    await expect(service.update(ID, { name: 'Late edit' })).rejects.toThrow(ConflictException);
    expect(repo.updateIfStatus).not.toHaveBeenCalled();
  });

  it('treats a PATCH without changes as a no-op', async () => {
    repo.findById.mockResolvedValue(row({ status: AnimalStatus.SOLD }));
    const res = await service.update(ID, { status: AnimalStatus.SOLD });
    expect(res.status).toBe(AnimalStatus.SOLD);
    expect(repo.updateIfStatus).not.toHaveBeenCalled();
  });

  it('allows editing details and archiving in one request', async () => {
    repo.findById.mockResolvedValue(row());
    repo.updateIfStatus.mockResolvedValue(row({ name: 'Bella', status: AnimalStatus.SOLD }));
    await service.update(ID, { name: 'Bella', status: AnimalStatus.SOLD });
    expect(repo.updateIfStatus).toHaveBeenCalledWith(
      tx,
      ID,
      AnimalStatus.ACTIVE,
      expect.objectContaining({ name: 'Bella', status: AnimalStatus.SOLD }),
    );
  });

  it('checks a new birth date against the first record', async () => {
    repo.findById.mockResolvedValue(row());
    repo.earliestRecordDate.mockResolvedValue(parseDateOnly('2025-01-10'));
    await expect(service.update(ID, { birthDate: '2025-02-01' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('fixes the type once production exists, checked inside the lock', async () => {
    repo.findById.mockResolvedValue(row());
    repo.hasProductionRecords.mockResolvedValue(true);
    await expect(service.update(ID, { type: AnimalType.GOAT })).rejects.toThrow(
      /once production records exist/,
    );
    expect(repo.hasProductionRecords).toHaveBeenCalledWith(tx, ID);
    expect(repo.updateIfStatus).not.toHaveBeenCalled();
  });

  it('does not look up production when the type is unchanged', async () => {
    repo.findById.mockResolvedValue(row());
    repo.updateIfStatus.mockResolvedValue(row({ name: 'Bella' }));
    await service.update(ID, { name: 'Bella', type: AnimalType.COW });
    expect(repo.hasProductionRecords).not.toHaveBeenCalled();
  });

  it('maps a duplicate tag on update to 409', async () => {
    repo.findById.mockResolvedValue(row());
    repo.updateIfStatus.mockRejectedValue(uniqueViolation());
    await expect(service.update(ID, { tagNumber: 'TR-0002' })).rejects.toThrow(ConflictException);
  });
});
