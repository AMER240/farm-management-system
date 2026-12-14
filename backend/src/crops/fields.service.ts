import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { archivedWhere } from '../common/archive/archive';
import { paginated, Paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { rethrowUnique } from '../common/errors/prisma-errors';
import { toFieldResponse } from './crops.mapper';
import {
  CreateFieldDto,
  FieldResponseDto,
  ListFieldsQueryDto,
  UpdateFieldDto,
} from './dto/field.dto';
import { PrismaService } from '../prisma/prisma.service';
import { PlantingPolicy } from './domain/planting-policy';
import { FieldsRepository } from './fields.repository';
import { PlantingsRepository } from './plantings.repository';

@Injectable()
export class FieldsService {
  /** Clock is overridable in tests. */
  now: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly fields: FieldsRepository,
    private readonly plantings: PlantingsRepository,
  ) {}

  async list(query: ListFieldsQueryDto): Promise<Paginated<FieldResponseDto>> {
    const where: Prisma.FieldWhereInput = {
      ...archivedWhere(query.archived),
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.fields.findMany(where, skip, take);
    return paginated(rows.map(toFieldResponse), total, query);
  }

  async get(id: string): Promise<FieldResponseDto> {
    const field = await this.fields.findById(id);
    if (!field) throw new NotFoundException('Field not found');
    return toFieldResponse(field);
  }

  async create(dto: CreateFieldDto): Promise<FieldResponseDto> {
    try {
      const field = await this.fields.create({
        name: dto.name,
        area: new Prisma.Decimal(dto.area),
        location: dto.location || null,
      });
      return toFieldResponse(field);
    } catch (e) {
      rethrowUnique(e, `A field named "${dto.name}" already exists`);
    }
  }

  async update(id: string, dto: UpdateFieldDto): Promise<FieldResponseDto> {
    await this.get(id);
    try {
      const field = await this.fields.update(id, {
        name: dto.name,
        area: dto.area !== undefined ? new Prisma.Decimal(dto.area) : undefined,
        location: dto.location !== undefined ? dto.location || null : undefined,
      });
      return toFieldResponse(field);
    } catch (e) {
      rethrowUnique(e, `A field named "${dto.name}" already exists`);
    }
  }

  /**
   * Soft delete (FR-06): the field and its planting/harvest history are kept.
   * Archived fields are hidden from default lists and take no new plantings
   * or harvests. Idempotent; the first archive timestamp is kept.
   */
  async archive(id: string): Promise<FieldResponseDto> {
    const field = await this.prisma.$transaction(async (tx) => {
      // Same lock as planting writes, so no planting can start meanwhile.
      const locked = await this.fields.lockForUpdate(tx, id);
      if (!locked) throw new NotFoundException('Field not found');
      if (locked.archivedAt) return this.fields.findById(id, tx);
      PlantingPolicy.assertFieldCanBeArchived(
        (await this.plantings.findActiveOnField(tx, id)) !== null,
      );
      return this.fields.setArchivedAt(tx, id, this.now());
    });
    return toFieldResponse(field!);
  }

  /** Makes an archived field available for new plantings again. Idempotent. */
  async restore(id: string): Promise<FieldResponseDto> {
    const field = await this.prisma.$transaction(async (tx) => {
      const locked = await this.fields.lockForUpdate(tx, id);
      if (!locked) throw new NotFoundException('Field not found');
      if (!locked.archivedAt) return this.fields.findById(id, tx);
      return this.fields.setArchivedAt(tx, id, null);
    });
    return toFieldResponse(field!);
  }
}
