import { Injectable } from '@nestjs/common';
import {
  Animal as AnimalRow,
  AnimalGender,
  AnimalStatus,
  AnimalType,
  HealthRecord,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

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
  findMany(filter: AnimalFilter, skip: number, take: number): Promise<[AnimalRow[], number]>;
  findById(id: string): Promise<AnimalRow | null>;
  /** Throws a Prisma P2002 error when tagNumber is taken. */
  create(data: Omit<AnimalData, 'status'>): Promise<AnimalRow>;
  /**
   * Compare-and-set update: applies only if the status is still `expected`
   * (protects transitions against concurrent changes). Null when it changed.
   */
  updateIfStatus(id: string, expected: AnimalStatus, data: AnimalData): Promise<AnimalRow | null>;
  /** Oldest record date of the animal (health records), or null. */
  earliestRecordDate(animalId: string): Promise<Date | null>;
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

  findById(id: string): Promise<AnimalRow | null> {
    return this.prisma.animal.findUnique({ where: { id } });
  }

  create(data: Omit<AnimalData, 'status'>): Promise<AnimalRow> {
    return this.prisma.animal.create({ data });
  }

  async updateIfStatus(
    id: string,
    expected: AnimalStatus,
    data: AnimalData,
  ): Promise<AnimalRow | null> {
    const res = await this.prisma.animal.updateMany({ where: { id, status: expected }, data });
    return res.count === 1 ? this.findById(id) : null;
  }

  async earliestRecordDate(animalId: string): Promise<Date | null> {
    const agg = await this.prisma.healthRecord.aggregate({
      where: { animalId },
      _min: { recordDate: true },
    });
    return agg._min.recordDate;
  }
}

export interface HealthRecordFilter {
  /** Inclusive UTC dates. */
  from?: Date;
  to?: Date;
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
  findForAnimal(animalId: string, recordId: string): Promise<HealthRecord | null>;
  create(animalId: string, data: HealthRecordData): Promise<HealthRecord>;
  update(recordId: string, data: Partial<HealthRecordData>): Promise<HealthRecord>;
  delete(recordId: string): Promise<void>;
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

  findForAnimal(animalId: string, recordId: string): Promise<HealthRecord | null> {
    return this.prisma.healthRecord.findFirst({ where: { id: recordId, animalId } });
  }

  create(animalId: string, data: HealthRecordData): Promise<HealthRecord> {
    return this.prisma.healthRecord.create({ data: { ...data, animalId } });
  }

  update(recordId: string, data: Partial<HealthRecordData>): Promise<HealthRecord> {
    return this.prisma.healthRecord.update({ where: { id: recordId }, data });
  }

  async delete(recordId: string): Promise<void> {
    await this.prisma.healthRecord.delete({ where: { id: recordId } });
  }
}
