import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { archivedWhere } from '../common/archive/archive';
import { paginated, Paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { rethrowUnique } from '../common/errors/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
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
  /** Clock is overridable in tests. */
  now: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cropTypes: CropTypesRepository,
  ) {}

  async list(query: ListCropTypesQueryDto): Promise<Paginated<CropTypeResponseDto>> {
    const where: Prisma.CropTypeWhereInput = {
      ...archivedWhere(query.archived),
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
    };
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

  async get(id: string): Promise<CropTypeResponseDto> {
    const cropType = await this.cropTypes.findById(id);
    if (!cropType) throw new NotFoundException('Crop type not found');
    return toCropTypeResponse(cropType);
  }

  /**
   * Soft delete (FR-06): the crop type and the plantings that used it are
   * kept. It is hidden from default lists and cannot be chosen for new
   * plantings; plantings already running continue. Idempotent.
   */
  archive(id: string): Promise<CropTypeResponseDto> {
    return this.setArchived(id, true);
  }

  /** Makes an archived crop type selectable again. Idempotent. */
  restore(id: string): Promise<CropTypeResponseDto> {
    return this.setArchived(id, false);
  }

  private async setArchived(id: string, archive: boolean): Promise<CropTypeResponseDto> {
    const cropType = await this.prisma.$transaction(async (tx) => {
      const current = await this.cropTypes.lock(tx, id, 'update');
      if (!current) throw new NotFoundException('Crop type not found');
      if ((current.archivedAt !== null) === archive) return current;
      return this.cropTypes.setArchivedAt(tx, id, archive ? this.now() : null);
    });
    return toCropTypeResponse(cropType);
  }
}
