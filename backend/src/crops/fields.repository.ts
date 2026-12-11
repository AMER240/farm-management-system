import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ACTIVE_PLANTING_STATUSES } from './domain/planting-policy';
import { FieldWithActive } from './crops.mapper';

const withActivePlanting = {
  plantings: {
    where: { status: { in: ACTIVE_PLANTING_STATUSES } },
    include: { cropType: { select: { name: true } } },
    take: 1,
  },
} satisfies Prisma.FieldInclude;

@Injectable()
export class FieldsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findMany(
    where: Prisma.FieldWhereInput,
    skip: number,
    take: number,
  ): Promise<[FieldWithActive[], number]> {
    return this.prisma.$transaction([
      this.prisma.field.findMany({
        where,
        include: withActivePlanting,
        orderBy: { name: 'asc' },
        skip,
        take,
      }),
      this.prisma.field.count({ where }),
    ]);
  }

  findById(id: string): Promise<FieldWithActive | null> {
    return this.prisma.field.findUnique({ where: { id }, include: withActivePlanting });
  }

  create(data: Prisma.FieldCreateInput): Promise<FieldWithActive> {
    return this.prisma.field.create({ data, include: withActivePlanting });
  }

  update(id: string, data: Prisma.FieldUpdateInput): Promise<FieldWithActive> {
    return this.prisma.field.update({ where: { id }, data, include: withActivePlanting });
  }

  /** Row lock serialising planting/harvest writes for one field. */
  async lockForUpdate(tx: Prisma.TransactionClient, id: string): Promise<boolean> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Field" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return rows.length > 0;
  }
}
