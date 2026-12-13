import { Injectable } from '@nestjs/common';
import { Prisma, ProductionRecord, ProductionUnit, ProductType } from '@prisma/client';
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

  findForAnimal(animalId: string, id: string): Promise<ProductionRecord | null> {
    return this.prisma.productionRecord.findFirst({ where: { id, animalId } });
  }

  create(data: Prisma.ProductionRecordUncheckedCreateInput): Promise<ProductionRecord> {
    return this.prisma.productionRecord.create({ data });
  }

  update(id: string, data: Prisma.ProductionRecordUncheckedUpdateInput): Promise<ProductionRecord> {
    return this.prisma.productionRecord.update({ where: { id }, data });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.productionRecord.delete({ where: { id } });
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
