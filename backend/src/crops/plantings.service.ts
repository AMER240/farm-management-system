import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ArchivePolicy } from '../common/archive/archive';
import { isUniqueViolation } from '../common/errors/prisma-errors';
import {
  paginated,
  Paginated,
  PaginationQueryDto,
  toSkipTake,
} from '../common/pagination/pagination-query.dto';
import { parseDateOnly, todayUtc } from '../common/validation/date-only';
import { PrismaService } from '../prisma/prisma.service';
import { CropTypesRepository } from './crop-types.repository';
import { toHarvestResponse, toPlantingResponse } from './crops.mapper';
import { isActivePlanting, PlantingPolicy } from './domain/planting-policy';
import { CreateHarvestDto, HarvestResponseDto } from './dto/harvest.dto';
import {
  CreatePlantingDto,
  ListPlantingsQueryDto,
  PlantingResponseDto,
  UpdatePlantingDto,
} from './dto/planting.dto';
import { FieldsRepository } from './fields.repository';
import { PlantingsRepository } from './plantings.repository';

const ACTIVE_CONFLICT = 'This field already has an active planting (PLANTED or GROWING)';

@Injectable()
export class PlantingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plantings: PlantingsRepository,
    private readonly fields: FieldsRepository,
    private readonly cropTypes: CropTypesRepository,
  ) {}

  async list(query: ListPlantingsQueryDto): Promise<Paginated<PlantingResponseDto>> {
    const where: Prisma.PlantingWhereInput = {
      fieldId: query.fieldId,
      cropTypeId: query.cropTypeId,
      status: query.status,
      plantingDate:
        query.from || query.to
          ? {
              gte: query.from ? parseDateOnly(query.from) : undefined,
              lte: query.to ? parseDateOnly(query.to) : undefined,
            }
          : undefined,
    };
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.plantings.findMany(where, skip, take);
    const totals = await this.plantings.harvestTotals(rows.map((r) => r.id));
    return paginated(
      rows.map((r) => toPlantingResponse(r, totals.get(r.id) ?? null)),
      total,
      query,
    );
  }

  async get(id: string): Promise<PlantingResponseDto> {
    const planting = await this.plantings.findById(id);
    if (!planting) throw new NotFoundException('Planting not found');
    const totals = await this.plantings.harvestTotals([id]);
    return toPlantingResponse(planting, totals.get(id) ?? null);
  }

  async create(dto: CreatePlantingDto): Promise<PlantingResponseDto> {
    const plantingDate = parseDateOnly(dto.plantingDate);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const field = await this.fields.lockForUpdate(tx, dto.fieldId);
        if (!field) throw new NotFoundException('Field not found');
        ArchivePolicy.assertActive(field.archivedAt, 'Field');
        const cropType = await this.cropTypes.lock(tx, dto.cropTypeId, 'share');
        if (!cropType) throw new NotFoundException('Crop type not found');
        ArchivePolicy.assertActive(cropType.archivedAt, 'Crop type');

        const expectedHarvestDate = PlantingPolicy.resolveExpectedHarvestDate(
          plantingDate,
          cropType.expectedGrowthDays,
          dto.expectedHarvestDate ? parseDateOnly(dto.expectedHarvestDate) : undefined,
        );
        if (await this.plantings.findActiveOnField(tx, dto.fieldId)) {
          throw new ConflictException(ACTIVE_CONFLICT);
        }
        PlantingPolicy.assertStartsAfterPreviousCycle(
          plantingDate,
          await this.plantings.previousCycleBound(tx, dto.fieldId),
        );
        return this.plantings.create(tx, {
          fieldId: dto.fieldId,
          cropTypeId: dto.cropTypeId,
          plantingDate,
          expectedHarvestDate,
          notes: dto.notes || null,
        });
      });
      return toPlantingResponse(created, null);
    } catch (e) {
      // Partial unique index backs up the check under concurrent requests.
      if (isUniqueViolation(e)) throw new ConflictException(ACTIVE_CONFLICT);
      throw e;
    }
  }

  private async lockPlanting(tx: Prisma.TransactionClient, id: string) {
    const found = await this.plantings.findPlain(id, tx);
    if (!found) throw new NotFoundException('Planting not found');
    const field = await this.fields.lockForUpdate(tx, found.fieldId);
    // The cycle may have closed while waiting for the field lock.
    const current = await this.plantings.findPlain(id, tx);
    if (!current) throw new NotFoundException('Planting not found');
    return { planting: current, fieldArchivedAt: field?.archivedAt ?? null };
  }

  async update(id: string, dto: UpdatePlantingDto): Promise<PlantingResponseDto> {
    const changesOtherThanNotes =
      dto.plantingDate !== undefined ||
      dto.expectedHarvestDate !== undefined ||
      dto.status !== undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      const { planting: current } = await this.lockPlanting(tx, id);

      const isNoop = dto.status === current.status && !dto.plantingDate && !dto.expectedHarvestDate;
      PlantingPolicy.assertEditable(current.status, changesOtherThanNotes && !isNoop);
      if (dto.status) PlantingPolicy.assertStatusTransition(current.status, dto.status);

      const plantingDate = dto.plantingDate
        ? parseDateOnly(dto.plantingDate)
        : current.plantingDate;
      const expected = dto.expectedHarvestDate
        ? parseDateOnly(dto.expectedHarvestDate)
        : current.expectedHarvestDate;
      PlantingPolicy.assertExpectedNotBeforePlanting(plantingDate, expected);

      if (dto.plantingDate && isActivePlanting(current.status)) {
        PlantingPolicy.assertStartsAfterPreviousCycle(
          plantingDate,
          await this.plantings.previousCycleBound(tx, current.fieldId, id),
        );
      }

      return this.plantings.update(tx, id, {
        plantingDate: dto.plantingDate ? plantingDate : undefined,
        expectedHarvestDate: dto.expectedHarvestDate ? expected : undefined,
        status: dto.status,
        notes: dto.notes === undefined ? undefined : dto.notes || null,
      });
    });
    const totals = await this.plantings.harvestTotals([id]);
    return toPlantingResponse(updated, totals.get(id) ?? null);
  }

  async listHarvests(
    plantingId: string,
    query: PaginationQueryDto,
  ): Promise<Paginated<HarvestResponseDto>> {
    if (!(await this.plantings.findPlain(plantingId)))
      throw new NotFoundException('Planting not found');
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.plantings.findHarvests(plantingId, skip, take);
    return paginated(rows.map(toHarvestResponse), total, query);
  }

  async createHarvest(
    plantingId: string,
    dto: CreateHarvestDto,
    now: Date = new Date(),
  ): Promise<HarvestResponseDto> {
    const harvestDate = parseDateOnly(dto.harvestDate);
    const harvest = await this.prisma.$transaction(async (tx) => {
      const { planting, fieldArchivedAt } = await this.lockPlanting(tx, plantingId);
      // Archived fields keep their history but take no new harvests.
      ArchivePolicy.assertActive(fieldArchivedAt, 'Field');

      PlantingPolicy.assertCanRecordHarvest(
        planting.status,
        await this.plantings.hasNextPlanting(tx, planting),
      );
      PlantingPolicy.assertHarvestDate(harvestDate, planting.plantingDate, todayUtc(now));

      if (isActivePlanting(planting.status)) {
        await this.plantings.update(tx, planting.id, {
          status: PlantingPolicy.statusAfterHarvest(),
        });
      }
      return this.plantings.createHarvest(tx, {
        plantingId,
        quantity: new Prisma.Decimal(dto.quantity),
        harvestDate,
        notes: dto.notes || null,
      });
    });
    return toHarvestResponse(harvest);
  }
}
