import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { HealthRecord } from '@prisma/client';
import { paginated, Paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { parseDateOnly, todayUtc } from '../common/validation/date-only';
import { toHealthRecordResponse } from './animals.mapper';
import { HEALTH_RECORDS_REPOSITORY, HealthRecordsRepository } from './animals.repository';
import { AnimalsService } from './animals.service';
import { Animal } from './domain/animal';
import {
  CreateHealthRecordDto,
  HealthRecordResponseDto,
  ListHealthRecordsQueryDto,
  UpdateHealthRecordDto,
} from './dto/health-record.dto';

/** Health records are always accessed through their parent animal (nested ownership). */
@Injectable()
export class HealthRecordsService {
  /** Clock is overridable in tests. */
  now: () => Date = () => new Date();

  constructor(
    private readonly animals: AnimalsService,
    @Inject(HEALTH_RECORDS_REPOSITORY) private readonly repo: HealthRecordsRepository,
  ) {}

  async list(
    animalId: string,
    query: ListHealthRecordsQueryDto,
  ): Promise<Paginated<HealthRecordResponseDto>> {
    await this.animals.getDomainAnimal(animalId);
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.repo.findMany(
      animalId,
      {
        from: query.from ? parseDateOnly(query.from) : undefined,
        to: query.to ? parseDateOnly(query.to) : undefined,
      },
      skip,
      take,
    );
    return paginated(rows.map(toHealthRecordResponse), total, query);
  }

  async create(animalId: string, dto: CreateHealthRecordDto): Promise<HealthRecordResponseDto> {
    const animal = await this.animals.getDomainAnimal(animalId);
    animal.assertCanReceiveRecords();
    const recordDate = parseDateOnly(dto.recordDate);
    animal.assertValidRecordDate(recordDate, todayUtc(this.now()));
    const record = await this.repo.create(animalId, {
      diagnosis: dto.diagnosis,
      treatment: dto.treatment || null,
      recordDate,
      notes: dto.notes || null,
    });
    return toHealthRecordResponse(record);
  }

  async update(
    animalId: string,
    recordId: string,
    dto: UpdateHealthRecordDto,
  ): Promise<HealthRecordResponseDto> {
    // Corrections stay possible after archiving; only new records are blocked.
    const { animal } = await this.getOwned(animalId, recordId);
    const recordDate = dto.recordDate ? parseDateOnly(dto.recordDate) : undefined;
    if (recordDate) animal.assertValidRecordDate(recordDate, todayUtc(this.now()));
    const record = await this.repo.update(recordId, {
      diagnosis: dto.diagnosis,
      treatment: dto.treatment === undefined ? undefined : dto.treatment || null,
      recordDate,
      notes: dto.notes === undefined ? undefined : dto.notes || null,
    });
    return toHealthRecordResponse(record);
  }

  async remove(animalId: string, recordId: string): Promise<void> {
    await this.getOwned(animalId, recordId);
    await this.repo.delete(recordId);
  }

  /** 404 when the animal is missing or the record belongs to another animal. */
  private async getOwned(
    animalId: string,
    recordId: string,
  ): Promise<{ animal: Animal; record: HealthRecord }> {
    const animal = await this.animals.getDomainAnimal(animalId);
    const record = await this.repo.findForAnimal(animalId, recordId);
    if (!record) throw new NotFoundException('Health record not found for this animal');
    return { animal, record };
  }
}
