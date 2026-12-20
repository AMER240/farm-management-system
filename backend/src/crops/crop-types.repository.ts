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

  /**
   * Locks a crop type row. Planting creation takes a shared lock (several
   * plantings may use one crop type at once); archive/restore take an
   * exclusive one, so a planting never starts with a just-archived crop type.
   */
  async lock(
    tx: Prisma.TransactionClient,
    id: string,
    mode: 'share' | 'update',
  ): Promise<CropType | null> {
    const rows =
      mode === 'share'
        ? await tx.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "CropType" WHERE "id" = ${id}::uuid FOR SHARE`
        : await tx.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "CropType" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return rows.length ? this.findById(id, tx) : null;
  }

  setArchivedAt(
    tx: Prisma.TransactionClient,
    id: string,
    archivedAt: Date | null,
  ): Promise<CropType> {
    return tx.cropType.update({ where: { id }, data: { archivedAt } });
  }

  create(data: Prisma.CropTypeCreateInput): Promise<CropType> {
    return this.prisma.cropType.create({ data });
  }

  update(id: string, data: Prisma.CropTypeUpdateInput): Promise<CropType> {
    return this.prisma.cropType.update({ where: { id }, data });
  }
}
