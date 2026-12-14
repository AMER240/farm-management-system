import { Injectable } from '@nestjs/common';
import {
  Animal as AnimalRow,
  AnimalGender,
  AnimalStatus,
  AnimalType,
  HealthRecord,
  Prisma,
} from '@prisma/client';
import { ArchivedFilter, archivedWhere } from '../common/archive/archive';
import { PrismaService } from '../prisma/prisma.service';

/** Tables a locked animal transaction may touch (BE-03 health, BE-04 production). */
export type AnimalTransaction = Pick<
  Prisma.TransactionClient,
  'animal' | 'healthRecord' | 'productionRecord'
>;

export interface AnimalFilter {
  type?: AnimalType;
  status?: AnimalStatus;
  /** Case-insensitive partial match on tagNumber. */
  tag?: string;
}

export interface AnimalData {
  tagNumber: string;
  name: string | null;
  type: AnimalType;
  birthDate: Date;
  gender: AnimalGender;
  status: AnimalStatus;
}

/**
 * Persistence port for animals. Services depend on this interface through the
 * ANIMALS_REPOSITORY token; PrismaAnimalsRepository is the adapter.
 */
export interface AnimalsRepository {
  withAnimalLock<T>(id: string, work: (tx: AnimalTransaction) => Promise<T>): Promise<T>;
  findMany(filter: AnimalFilter, skip: number, take: number): Promise<[AnimalRow[], number]>;
  findById(id: string, db?: AnimalTransaction): Promise<AnimalRow | null>;
  /** Throws a Prisma P2002 error when tagNumber is taken. */
  create(data: Omit<AnimalData, 'status'>): Promise<AnimalRow>;
  /**
   * Compare-and-set update: applies only if the status is still `expected`
   * (protects transitions against concurrent changes). Null when it changed.
   */
  updateIfStatus(
    tx: AnimalTransaction,
    id: string,
    expected: AnimalStatus,
    data: AnimalData,
  ): Promise<AnimalRow | null>;
  /** Oldest record date of the animal (health and production records), or null. */
  earliestRecordDate(tx: AnimalTransaction, animalId: string): Promise<Date | null>;
  /** True when the animal has at least one production record (BE-04). */
  hasProductionRecords(tx: AnimalTransaction, animalId: string): Promise<boolean>;
}

export const ANIMALS_REPOSITORY = Symbol('ANIMALS_REPOSITORY');

@Injectable()
export class PrismaAnimalsRepository implements AnimalsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany(filter: AnimalFilter, skip: number, take: number): Promise<[AnimalRow[], number]> {
    const where: Prisma.AnimalWhereInput = {
      type: filter.type,
      status: filter.status,
      tagNumber: filter.tag ? { contains: filter.tag, mode: 'insensitive' } : undefined,
    };
    return this.prisma.$transaction([
      this.prisma.animal.findMany({
        where,
        orderBy: [{ tagNumber: 'asc' }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.animal.count({ where }),
    ]);
  }

  withAnimalLock<T>(id: string, work: (tx: AnimalTransaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        // Serialize lifecycle and timeline changes before reading either table.
        await tx.$queryRaw`SELECT id FROM "Animal" WHERE id = ${id}::uuid FOR UPDATE`;
        return work(tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  findById(id: string, db: AnimalTransaction = this.prisma): Promise<AnimalRow | null> {
    return db.animal.findUnique({ where: { id } });
  }

  create(data: Omit<AnimalData, 'status'>): Promise<AnimalRow> {
    return this.prisma.animal.create({ data });
  }

  async updateIfStatus(
    tx: AnimalTransaction,
    id: string,
    expected: AnimalStatus,
    data: AnimalData,
  ): Promise<AnimalRow | null> {
    const res = await tx.animal.updateMany({ where: { id, status: expected }, data });
    return res.count === 1 ? this.findById(id, tx) : null;
  }

  async earliestRecordDate(tx: AnimalTransaction, animalId: string): Promise<Date | null> {
    const where = { animalId };
    const _min = { recordDate: true } as const;
    const [health, production] = await Promise.all([
      tx.healthRecord.aggregate({ where, _min }),
      tx.productionRecord.aggregate({ where, _min }),
    ]);
    const dates = [health._min.recordDate, production._min.recordDate].filter(
      (d): d is Date => d !== null,
    );
    return dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null;
  }

  async hasProductionRecords(tx: AnimalTransaction, animalId: string): Promise<boolean> {
    const found = await tx.productionRecord.findFirst({
      where: { animalId },
      select: { id: true },
    });
    return found !== null;
  }
}

export interface HealthRecordFilter {
  /** Inclusive UTC dates. */
  from?: Date;
  to?: Date;
  /** Default: active (non-archived) records only. */
  archived?: ArchivedFilter;
}

export interface HealthRecordData {
  diagnosis: string;
  treatment: string | null;
  recordDate: Date;
  notes: string | null;
}

/** Persistence port for health records, always scoped to their parent animal. */
export interface HealthRecordsRepository {
  findMany(
    animalId: string,
    filter: HealthRecordFilter,
    skip: number,
    take: number,
  ): Promise<[HealthRecord[], number]>;
  /** Null when the record does not exist or belongs to another animal. */
  findForAnimal(
    tx: AnimalTransaction,
    animalId: string,
    recordId: string,
  ): Promise<HealthRecord | null>;
  create(tx: AnimalTransaction, animalId: string, data: HealthRecordData): Promise<HealthRecord>;
  update(
    tx: AnimalTransaction,
    recordId: string,
    data: Partial<HealthRecordData>,
  ): Promise<HealthRecord>;
  /**
   * Archives (date) or restores (null) a record. Health records are never
   * physically deleted, so the animal's medical history is preserved.
   */
  setArchivedAt(
    tx: AnimalTransaction,
    recordId: string,
    archivedAt: Date | null,
  ): Promise<HealthRecord>;
}

export const HEALTH_RECORDS_REPOSITORY = Symbol('HEALTH_RECORDS_REPOSITORY');

@Injectable()
export class PrismaHealthRecordsRepository implements HealthRecordsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany(
    animalId: string,
    filter: HealthRecordFilter,
    skip: number,
    take: number,
  ): Promise<[HealthRecord[], number]> {
    const where: Prisma.HealthRecordWhereInput = {
      animalId,
      ...archivedWhere(filter.archived),
      recordDate: filter.from || filter.to ? { gte: filter.from, lte: filter.to } : undefined,
    };
    return this.prisma.$transaction([
      this.prisma.healthRecord.findMany({
        where,
        orderBy: [{ recordDate: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take,
      }),
      this.prisma.healthRecord.count({ where }),
    ]);
  }

  findForAnimal(
    tx: AnimalTransaction,
    animalId: string,
    recordId: string,
  ): Promise<HealthRecord | null> {
    return tx.healthRecord.findFirst({ where: { id: recordId, animalId } });
  }

  create(tx: AnimalTransaction, animalId: string, data: HealthRecordData): Promise<HealthRecord> {
    return tx.healthRecord.create({ data: { ...data, animalId } });
  }

  update(
    tx: AnimalTransaction,
    recordId: string,
    data: Partial<HealthRecordData>,
  ): Promise<HealthRecord> {
    return tx.healthRecord.update({ where: { id: recordId }, data });
  }

  setArchivedAt(
    tx: AnimalTransaction,
    recordId: string,
    archivedAt: Date | null,
  ): Promise<HealthRecord> {
    return tx.healthRecord.update({ where: { id: recordId }, data: { archivedAt } });
  }
}
