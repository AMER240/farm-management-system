import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { paginated, Paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { rethrowUnique } from '../common/errors/prisma-errors';
import { CropTypesRepository } from './crop-types.repository';
import { toCropTypeResponse } from './crops.mapper';
import {
  CreateCropTypeDto,
  CropTypeResponseDto,
  ListCropTypesQueryDto,
  UpdateCropTypeDto,
} from './dto/crop-type.dto';

@Injectable()
export class CropTypesService {
  constructor(private readonly cropTypes: CropTypesRepository) {}

  async list(query: ListCropTypesQueryDto): Promise<Paginated<CropTypeResponseDto>> {
    const where: Prisma.CropTypeWhereInput = query.search
      ? { name: { contains: query.search, mode: 'insensitive' } }
      : {};
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.cropTypes.findMany(where, skip, take);
    return paginated(rows.map(toCropTypeResponse), total, query);
  }

  async create(dto: CreateCropTypeDto): Promise<CropTypeResponseDto> {
    try {
      return toCropTypeResponse(await this.cropTypes.create(dto));
    } catch (e) {
      rethrowUnique(e, `A crop type named "${dto.name}" already exists`);
    }
  }

  /** Changing growth days does not rewrite expected dates of existing plantings. */
  async update(id: string, dto: UpdateCropTypeDto): Promise<CropTypeResponseDto> {
    if (!(await this.cropTypes.findById(id))) throw new NotFoundException('Crop type not found');
    try {
      return toCropTypeResponse(await this.cropTypes.update(id, dto));
    } catch (e) {
      rethrowUnique(e, `A crop type named "${dto.name}" already exists`);
    }
  }
}
