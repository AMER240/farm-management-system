import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { paginated, Paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { rethrowUnique } from '../common/errors/prisma-errors';
import { toFieldResponse } from './crops.mapper';
import {
  CreateFieldDto,
  FieldResponseDto,
  ListFieldsQueryDto,
  UpdateFieldDto,
} from './dto/field.dto';
import { FieldsRepository } from './fields.repository';

@Injectable()
export class FieldsService {
  constructor(private readonly fields: FieldsRepository) {}

  async list(query: ListFieldsQueryDto): Promise<Paginated<FieldResponseDto>> {
    const where: Prisma.FieldWhereInput = query.search
      ? { name: { contains: query.search, mode: 'insensitive' } }
      : {};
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
}
