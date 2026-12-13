import { Injectable } from '@nestjs/common';
import { CropType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CropTypesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany(
    where: Prisma.CropTypeWhereInput,
    skip: number,
    take: number,
  ): Promise<[CropType[], number]> {
    return this.prisma.$transaction([
      this.prisma.cropType.findMany({ where, orderBy: { name: 'asc' }, skip, take }),
      this.prisma.cropType.count({ where }),
    ]);
  }

  findById(id: string, db: Prisma.TransactionClient = this.prisma): Promise<CropType | null> {
    return db.cropType.findUnique({ where: { id } });
  }

  create(data: Prisma.CropTypeCreateInput): Promise<CropType> {
    return this.prisma.cropType.create({ data });
  }

  update(id: string, data: Prisma.CropTypeUpdateInput): Promise<CropType> {
    return this.prisma.cropType.update({ where: { id }, data });
  }
}
