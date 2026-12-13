import { Injectable } from '@nestjs/common';
import { Prisma, ProductionRecord, ProductionUnit, ProductType } from '@prisma/client';
import { AnimalTransaction } from '../animals/animals.repository';
import { PrismaService } from '../prisma/prisma.service';

export interface ProductionGroup {
  productType: ProductType;
  unit: ProductionUnit;
  quantity: Prisma.Decimal;
  records: number;
}

export interface DailyProductionGroup extends ProductionGroup {
  recordDate: Date;
}

@Injectable()
export class ProductionRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany(
    where: Prisma.ProductionRecordWhereInput,
    skip: number,
    take: number,
  ): Promise<[ProductionRecord[], number]> {
    return this.prisma.$transaction([
      this.prisma.productionRecord.findMany({
        where,
        orderBy: [{ recordDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.productionRecord.count({ where }),
    ]);
  }

  findForAnimal(
    animalId: string,
    id: string,
    db: AnimalTransaction = this.prisma,
  ): Promise<ProductionRecord | null> {
    return db.productionRecord.findFirst({ where: { id, animalId } });
  }

  // Writes take the transaction of AnimalsService.withLockedAnimal, so they are
  // serialized with animal status and birthDate changes on the parent row.

  create(
    tx: AnimalTransaction,
    data: Prisma.ProductionRecordUncheckedCreateInput,
  ): Promise<ProductionRecord> {
    return tx.productionRecord.create({ data });
  }

  update(
    tx: AnimalTransaction,
    id: string,
    data: Prisma.ProductionRecordUncheckedUpdateInput,
  ): Promise<ProductionRecord> {
    return tx.productionRecord.update({ where: { id }, data });
  }

  async delete(tx: AnimalTransaction, id: string): Promise<void> {
    await tx.productionRecord.delete({ where: { id } });
  }

  /** Sums in the database, one row per product AND unit. */
  async totals(where: Prisma.ProductionRecordWhereInput): Promise<ProductionGroup[]> {
    const rows = await this.prisma.productionRecord.groupBy({
      by: ['productType', 'unit'],
      where,
      _sum: { quantity: true },
      _count: { _all: true },
      orderBy: [{ productType: 'asc' }, { unit: 'asc' }],
    });
    return rows.map((r) => ({
      productType: r.productType,
      unit: r.unit,
      quantity: r._sum.quantity ?? new Prisma.Decimal(0),
      records: r._count._all,
    }));
  }

  /** Daily sums in the database, one row per day, product AND unit. */
  async daily(where: Prisma.ProductionRecordWhereInput): Promise<DailyProductionGroup[]> {
    const rows = await this.prisma.productionRecord.groupBy({
      by: ['recordDate', 'productType', 'unit'],
      where,
      _sum: { quantity: true },
      _count: { _all: true },
      orderBy: [{ recordDate: 'asc' }, { productType: 'asc' }, { unit: 'asc' }],
    });
    return rows.map((r) => ({
      recordDate: r.recordDate,
      productType: r.productType,
      unit: r.unit,
      quantity: r._sum.quantity ?? new Prisma.Decimal(0),
      records: r._count._all,
    }));
  }
}

/** Inclusive UTC date range filter on recordDate (DATE column). */
export function recordDateRange(from?: Date, to?: Date): Prisma.DateTimeFilter | undefined {
  if (!from && !to) return undefined;
  return { gte: from, lte: to };
}
