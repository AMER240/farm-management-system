import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { HealthRecord } from '@prisma/client';
import { paginated, Paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { parseDateOnly, todayUtc } from '../common/validation/date-only';
import { toHealthRecordResponse } from './animals.mapper';
import {
  HEALTH_RECORDS_REPOSITORY,
  HealthRecordsRepository,
  AnimalTransaction,
} from './animals.repository';
import { AnimalsService } from './animals.service';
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
        archived: query.archived,
      },
      skip,
      take,
    );
    return paginated(rows.map(toHealthRecordResponse), total, query);
  }

  async create(animalId: string, dto: CreateHealthRecordDto): Promise<HealthRecordResponseDto> {
    return this.animals.withLockedAnimal(animalId, async (animal, tx) => {
      animal.assertCanReceiveRecords();
      const recordDate = parseDateOnly(dto.recordDate);
      animal.assertValidRecordDate(recordDate, todayUtc(this.now()));
      const record = await this.repo.create(tx, animalId, {
        diagnosis: dto.diagnosis,
        treatment: dto.treatment || null,
        recordDate,
        notes: dto.notes || null,
      });
      return toHealthRecordResponse(record);
    });
  }

  async update(
    animalId: string,
    recordId: string,
    dto: UpdateHealthRecordDto,
  ): Promise<HealthRecordResponseDto> {
    // Corrections stay possible after archiving; only new records are blocked.
    return this.animals.withLockedAnimal(animalId, async (animal, tx) => {
      await this.assertOwned(tx, animalId, recordId);
      const recordDate = dto.recordDate ? parseDateOnly(dto.recordDate) : undefined;
      if (recordDate) animal.assertValidRecordDate(recordDate, todayUtc(this.now()));
      const record = await this.repo.update(tx, recordId, {
        diagnosis: dto.diagnosis,
        treatment: dto.treatment === undefined ? undefined : dto.treatment || null,
        recordDate,
        notes: dto.notes === undefined ? undefined : dto.notes || null,
      });
      return toHealthRecordResponse(record);
    });
  }

  /**
   * Soft delete (FR-04): the record and its link to the animal are kept and
   * only hidden from the default list. Idempotent; allowed for archived
   * animals too, like corrections.
   */
  async archive(animalId: string, recordId: string): Promise<HealthRecordResponseDto> {
    return this.animals.withLockedAnimal(animalId, async (_, tx) => {
      const record = await this.assertOwned(tx, animalId, recordId);
      if (record.archivedAt) return toHealthRecordResponse(record);
      return toHealthRecordResponse(await this.repo.setArchivedAt(tx, recordId, this.now()));
    });
  }

  /** Brings an archived record back into the default history. Idempotent. */
  async restore(animalId: string, recordId: string): Promise<HealthRecordResponseDto> {
    return this.animals.withLockedAnimal(animalId, async (_, tx) => {
      const record = await this.assertOwned(tx, animalId, recordId);
      if (!record.archivedAt) return toHealthRecordResponse(record);
      return toHealthRecordResponse(await this.repo.setArchivedAt(tx, recordId, null));
    });
  }

  private async assertOwned(
    tx: AnimalTransaction,
    animalId: string,
    recordId: string,
  ): Promise<HealthRecord> {
    const record = await this.repo.findForAnimal(tx, animalId, recordId);
    if (!record) throw new NotFoundException('Health record not found for this animal');
    return record;
  }
}
