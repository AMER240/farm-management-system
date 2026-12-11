import { Injectable } from '@nestjs/common';
import { Harvest, Planting, PlantingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlantingWithRefs } from './crops.mapper';

const refs = {
  field: { select: { id: true, name: true } },
  cropType: { select: { id: true, name: true } },
  _count: { select: { harvests: true } },
} satisfies Prisma.PlantingInclude;

@Injectable()
export class PlantingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany(
    where: Prisma.PlantingWhereInput,
    skip: number,
    take: number,
  ): Promise<[PlantingWithRefs[], number]> {
    return this.prisma.$transaction([
      this.prisma.planting.findMany({
        where,
        include: refs,
        orderBy: [{ plantingDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.planting.count({ where }),
    ]);
  }

  findById(
    id: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<PlantingWithRefs | null> {
    return db.planting.findUnique({ where: { id }, include: refs });
  }

  findPlain(id: string, db: Prisma.TransactionClient = this.prisma): Promise<Planting | null> {
    return db.planting.findUnique({ where: { id } });
  }

  /** Harvest KG totals per planting, in one grouped query (no N+1). */
  async harvestTotals(plantingIds: string[]): Promise<Map<string, Prisma.Decimal>> {
    if (plantingIds.length === 0) return new Map();
    const rows = await this.prisma.harvest.groupBy({
      by: ['plantingId'],
      where: { plantingId: { in: plantingIds } },
      _sum: { quantity: true },
    });
    return new Map(
      rows.map((r) => [r.plantingId, r._sum.quantity ?? new Prisma.Decimal(0)] as const),
    );
  }

  findActiveOnField(tx: Prisma.TransactionClient, fieldId: string, excludeId?: string) {
    return tx.planting.findFirst({
      where: {
        fieldId,
        status: { in: [PlantingStatus.PLANTED, PlantingStatus.GROWING] },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }

  /**
   * Latest date of any previous, non-cancelled cycle on a field: its planting
   * date or its latest harvest date. New cycles must not start before it.
   */
  async previousCycleBound(
    tx: Prisma.TransactionClient,
    fieldId: string,
    excludeId?: string,
  ): Promise<Date | null> {
    const exclude = excludeId ? { id: { not: excludeId } } : {};
    const [lastPlanting, lastHarvest] = await Promise.all([
      tx.planting.aggregate({
        where: { fieldId, status: { not: PlantingStatus.CANCELLED }, ...exclude },
        _max: { plantingDate: true },
      }),
      tx.harvest.aggregate({
        where: { planting: { fieldId, ...exclude } },
        _max: { harvestDate: true },
      }),
    ]);
    const dates = [lastPlanting._max.plantingDate, lastHarvest._max.harvestDate].filter(
      (d): d is Date => d != null,
    );
    if (dates.length === 0) return null;
    return new Date(Math.max(...dates.map((d) => d.getTime())));
  }

  /** True when a newer, non-cancelled planting exists on the same field. */
  async hasNextPlanting(tx: Prisma.TransactionClient, planting: Planting): Promise<boolean> {
    const count = await tx.planting.count({
      where: {
        fieldId: planting.fieldId,
        id: { not: planting.id },
        status: { not: PlantingStatus.CANCELLED },
        createdAt: { gt: planting.createdAt },
      },
    });
    return count > 0;
  }

  create(tx: Prisma.TransactionClient, data: Prisma.PlantingUncheckedCreateInput) {
    return tx.planting.create({ data, include: refs });
  }

  update(tx: Prisma.TransactionClient, id: string, data: Prisma.PlantingUncheckedUpdateInput) {
    return tx.planting.update({ where: { id }, data, include: refs });
  }

  createHarvest(
    tx: Prisma.TransactionClient,
    data: Prisma.HarvestUncheckedCreateInput,
  ): Promise<Harvest> {
    return tx.harvest.create({ data });
  }

  findHarvests(plantingId: string, skip: number, take: number): Promise<[Harvest[], number]> {
    const where = { plantingId };
    return this.prisma.$transaction([
      this.prisma.harvest.findMany({
        where,
        orderBy: [{ harvestDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.harvest.count({ where }),
    ]);
  }
}
