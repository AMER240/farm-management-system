import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { paginated, Paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { parseDateOnly, todayUtc } from '../common/validation/date-only';
import { decimalToString } from '../common/validation/decimal';
import { AnimalTransaction } from '../animals/animals.repository';
import { AnimalsService } from '../animals/animals.service';
import { ProducingAnimal, ProductionPolicy } from './domain/production-policy';
import { ProductionStrategyRegistry } from './domain/production-strategy.registry';
import {
  CreateProductionRecordDto,
  ListProductionRecordsQueryDto,
  ProductionRecordResponseDto,
  ProductionSummaryQueryDto,
  ProductionSummaryResponseDto,
  UpdateProductionRecordDto,
} from './dto/production-record.dto';
import { toProductionResponse } from './production.mapper';
import { recordDateRange, ProductionRepository } from './production.repository';

const RECORD_NOT_FOUND = 'Production record not found';

/** Blank notes are stored as null. */
const normaliseNotes = (notes: string | null | undefined): string | null | undefined =>
  notes === undefined ? undefined : notes?.trim() || null;

const parseOptionalDate = (value?: string): Date | undefined =>
  value ? parseDateOnly(value) : undefined;

@Injectable()
export class ProductionService {
  /** Clock is overridable in tests. */
  now: () => Date = () => new Date();

  constructor(
    private readonly repo: ProductionRepository,
    private readonly animals: AnimalsService,
    private readonly strategies: ProductionStrategyRegistry,
  ) {}

  async list(
    animalId: string,
    query: ListProductionRecordsQueryDto,
  ): Promise<Paginated<ProductionRecordResponseDto>> {
    await this.getAnimal(animalId);
    const where: Prisma.ProductionRecordWhereInput = {
      animalId,
      productType: query.productType,
      recordDate: recordDateRange(parseOptionalDate(query.from), parseOptionalDate(query.to)),
    };
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.repo.findMany(where, skip, take);
    return paginated(rows.map(toProductionResponse), total, query);
  }

  async get(animalId: string, recordId: string): Promise<ProductionRecordResponseDto> {
    await this.getAnimal(animalId);
    return toProductionResponse(await this.findRecord(animalId, recordId));
  }

  /** Totals for one animal, aggregated in the database per product AND unit. */
  async summary(
    animalId: string,
    query: ProductionSummaryQueryDto,
  ): Promise<ProductionSummaryResponseDto> {
    await this.getAnimal(animalId);
    const groups = await this.repo.totals({
      animalId,
      recordDate: recordDateRange(parseOptionalDate(query.from), parseOptionalDate(query.to)),
    });
    return {
      animalId,
      totals: groups.map((g) => {
        // The strategy re-checks that the group's unit belongs to its product.
        const total = this.strategies.forProduct(g.productType).aggregate([g]);
        return {
          productType: total.productType,
          unit: total.unit,
          quantity: decimalToString(total.quantity),
          records: g.records,
        };
      }),
    };
  }

  /**
   * All writes run inside AnimalsService.withLockedAnimal: the parent animal
   * row is locked (SELECT ... FOR UPDATE) for the whole transaction, so a write
   * cannot interleave with an archive or a birthDate change in BE-03.
   */
  async create(
    animalId: string,
    dto: CreateProductionRecordDto,
  ): Promise<ProductionRecordResponseDto> {
    const recordDate = parseDateOnly(dto.recordDate);
    const quantity = new Prisma.Decimal(dto.quantity);
    const strategy = this.strategies.forProduct(dto.productType);
    return this.animals.withLockedAnimal(animalId, async (animal, tx) => {
      ProductionPolicy.assertCanProduce(animal);
      animal.assertValidRecordDate(recordDate, todayUtc(this.now()));
      strategy.validate(animal.type, quantity, dto.unit);

      const record = await this.repo.create(tx, {
        animalId,
        productType: strategy.productType,
        unit: strategy.unit,
        quantity,
        recordDate,
        notes: normaliseNotes(dto.notes) ?? null,
      });
      return toProductionResponse(record);
    });
  }

  /**
   * Corrections stay possible after an animal is sold or dies, so the history
   * can be fixed; only new records are blocked for archived animals.
   */
  async update(
    animalId: string,
    recordId: string,
    dto: UpdateProductionRecordDto,
  ): Promise<ProductionRecordResponseDto> {
    return this.animals.withLockedAnimal(animalId, async (animal, tx) => {
      const current = await this.findRecord(animalId, recordId, tx);

      const recordDate = dto.recordDate ? parseDateOnly(dto.recordDate) : current.recordDate;
      const quantity = dto.quantity ? new Prisma.Decimal(dto.quantity) : current.quantity;
      animal.assertValidRecordDate(recordDate, todayUtc(this.now()));
      const strategy = this.strategies.forProduct(dto.productType ?? current.productType);
      // A product change without a unit gets the new product's unit.
      strategy.validate(animal.type, quantity, dto.unit);

      const record = await this.repo.update(tx, current.id, {
        productType: strategy.productType,
        unit: strategy.unit,
        quantity: dto.quantity ? quantity : undefined,
        recordDate: dto.recordDate ? recordDate : undefined,
        notes: normaliseNotes(dto.notes),
      });
      return toProductionResponse(record);
    });
  }

  async remove(animalId: string, recordId: string): Promise<void> {
    return this.animals.withLockedAnimal(animalId, async (_, tx) => {
      const record = await this.findRecord(animalId, recordId, tx);
      await this.repo.delete(tx, record.id);
    });
  }

  private getAnimal(animalId: string): Promise<ProducingAnimal> {
    return this.animals.getDomainAnimal(animalId);
  }

  private async findRecord(animalId: string, recordId: string, db?: AnimalTransaction) {
    const record = await this.repo.findForAnimal(animalId, recordId, db);
    if (!record) throw new NotFoundException(RECORD_NOT_FOUND);
    return record;
  }
}
