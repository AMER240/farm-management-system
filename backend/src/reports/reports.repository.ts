import { Injectable } from '@nestjs/common';
import { InventoryItem, PlantingStatus, Prisma, Role, TaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const LOW_STOCK_ITEM_LIMIT = 50;

/** Aggregation queries for the modules owned by BE-05/06/07. No N+1. */
@Injectable()
export class ReportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Active (non-archived) fields. */
  countFields(): Promise<number> {
    return this.prisma.field.count({ where: { archivedAt: null } });
  }

  async plantingsByStatus(): Promise<Map<PlantingStatus, number>> {
    const rows = await this.prisma.planting.groupBy({ by: ['status'], _count: { _all: true } });
    return new Map(rows.map((r) => [r.status, r._count._all] as const));
  }

  async harvestTotal(from: Date, to: Date): Promise<{ total: Prisma.Decimal; count: number }> {
    const agg = await this.prisma.harvest.aggregate({
      where: { harvestDate: { gte: from, lte: to } },
      _sum: { quantity: true },
      _count: { _all: true },
    });
    return { total: agg._sum.quantity ?? new Prisma.Decimal(0), count: agg._count._all };
  }

  async harvestDaily(from: Date, to: Date): Promise<{ date: Date; quantity: Prisma.Decimal }[]> {
    const rows = await this.prisma.harvest.groupBy({
      by: ['harvestDate'],
      where: { harvestDate: { gte: from, lte: to } },
      _sum: { quantity: true },
      orderBy: { harvestDate: 'asc' },
    });
    return rows.map((r) => ({
      date: r.harvestDate,
      quantity: r._sum.quantity ?? new Prisma.Decimal(0),
    }));
  }

  lowStock(): Promise<[InventoryItem[], number]> {
    const where: Prisma.InventoryItemWhereInput = {
      archivedAt: null,
      currentQuantity: { lte: this.prisma.inventoryItem.fields.minQuantity },
    };
    return this.prisma.$transaction([
      this.prisma.inventoryItem.findMany({
        where,
        orderBy: { name: 'asc' },
        take: LOW_STOCK_ITEM_LIMIT,
      }),
      this.prisma.inventoryItem.count({ where }),
    ]);
  }

  async tasksByStatus(): Promise<Map<TaskStatus, number>> {
    const rows = await this.prisma.task.groupBy({ by: ['status'], _count: { _all: true } });
    return new Map(rows.map((r) => [r.status, r._count._all] as const));
  }

  countOverdueTasks(today: Date): Promise<number> {
    return this.prisma.task.count({
      where: { dueDate: { lt: today }, status: { not: TaskStatus.DONE } },
    });
  }

  /**
   * Task counts per employee in one aggregate query (LEFT JOIN + FILTER, no
   * N+1). Lists every active user, plus inactive users who still have
   * assigned tasks, so employees without tasks appear with zero counts.
   * Overdue = not DONE and dueDate before `today` (same rule as the summary).
   */
  tasksByEmployee(today: Date): Promise<EmployeeTaskCounts[]> {
    return this.prisma.$queryRaw<EmployeeTaskCounts[]>`
      SELECT u."id",
             u."fullName",
             u."email",
             u."role",
             u."isActive",
             COUNT(t."id")::int AS "totalAssigned",
             (COUNT(t."id") FILTER (WHERE t."status" = 'DONE'))::int AS "completed",
             (COUNT(t."id") FILTER (WHERE t."status" <> 'DONE'))::int AS "open",
             (COUNT(t."id") FILTER (
               WHERE t."status" <> 'DONE' AND t."dueDate" < ${today}::date
             ))::int AS "overdue"
        FROM "User" u
        LEFT JOIN "Task" t ON t."assignedToId" = u."id"
       GROUP BY u."id"
      HAVING u."isActive" OR COUNT(t."id") > 0
       ORDER BY u."fullName" ASC, u."id" ASC`;
  }
}

export interface EmployeeTaskCounts {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  isActive: boolean;
  totalAssigned: number;
  completed: number;
  open: number;
  overdue: number;
}
