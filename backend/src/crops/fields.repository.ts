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

export interface LockedField {
  id: string;
  archivedAt: Date | null;
}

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

  findById(
    id: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<FieldWithActive | null> {
    return db.field.findUnique({ where: { id }, include: withActivePlanting });
  }

  create(data: Prisma.FieldCreateInput): Promise<FieldWithActive> {
    return this.prisma.field.create({ data, include: withActivePlanting });
  }

  update(id: string, data: Prisma.FieldUpdateInput): Promise<FieldWithActive> {
    return this.prisma.field.update({ where: { id }, data, include: withActivePlanting });
  }

  /**
   * Row lock serialising planting/harvest writes and archive/restore for one
   * field. Returns the locked row's archive state, or null when not found.
   */
  async lockForUpdate(tx: Prisma.TransactionClient, id: string): Promise<LockedField | null> {
    const rows = await tx.$queryRaw<LockedField[]>`
      SELECT "id", "archivedAt" FROM "Field" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  }

  setArchivedAt(
    tx: Prisma.TransactionClient,
    id: string,
    archivedAt: Date | null,
  ): Promise<FieldWithActive> {
    return tx.field.update({ where: { id }, data: { archivedAt }, include: withActivePlanting });
  }
}
