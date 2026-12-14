import { Inject, Injectable } from '@nestjs/common';
import { PlantingStatus, Prisma, TaskStatus } from '@prisma/client';
import { decimalToString } from '../common/validation/decimal';
import { formatDateOnly, todayUtc } from '../common/validation/date-only';
import { ACTIVE_PLANTING_STATUSES } from '../crops/domain/planting-policy';
import { ReportRange } from './domain/report-range';
import {
  EmployeeTaskReportDto,
  HarvestReportDto,
  ProductionReportDto,
  ReportRangeQueryDto,
  SummaryReportDto,
} from './dto/report.dto';
import { ANIMAL_REPORT_SOURCE, AnimalReportSource } from './ports/animal-report.source';
import { PRODUCTION_REPORT_SOURCE, ProductionReportSource } from './ports/production-report.source';
import { ReportsRepository } from './reports.repository';

const sum = (values: Prisma.Decimal[]): Prisma.Decimal =>
  values.reduce((acc, v) => acc.plus(v), new Prisma.Decimal(0));

@Injectable()
export class ReportsService {
  /** Clock is overridable in tests. */
  now: () => Date = () => new Date();

  constructor(
    private readonly repo: ReportsRepository,
    @Inject(ANIMAL_REPORT_SOURCE) private readonly animals: AnimalReportSource,
    @Inject(PRODUCTION_REPORT_SOURCE) private readonly production: ProductionReportSource,
  ) {}

  async summary(query: ReportRangeQueryDto): Promise<SummaryReportDto> {
    const now = this.now();
    const range = ReportRange.resolve(query.from, query.to, now);

    // Independent aggregate queries run in parallel.
    const [
      animalsByType,
      animalsByStatus,
      fieldTotal,
      plantingCounts,
      productionTotals,
      harvest,
      [lowStockItems, lowStockCount],
      taskCounts,
      overdue,
    ] = await Promise.all([
      this.animals.countByType(),
      this.animals.countByStatus(),
      this.repo.countFields(),
      this.repo.plantingsByStatus(),
      this.production.totals(range.from, range.to),
      this.repo.harvestTotal(range.from, range.to),
      this.repo.lowStock(),
      this.repo.tasksByStatus(),
      this.repo.countOverdueTasks(todayUtc(now)),
    ]);

    const activePlantings = ACTIVE_PLANTING_STATUSES.reduce(
      (n, s) => n + (plantingCounts.get(s) ?? 0),
      0,
    );
    const tasksByStatus = {
      [TaskStatus.TODO]: taskCounts.get(TaskStatus.TODO) ?? 0,
      [TaskStatus.IN_PROGRESS]: taskCounts.get(TaskStatus.IN_PROGRESS) ?? 0,
      [TaskStatus.DONE]: taskCounts.get(TaskStatus.DONE) ?? 0,
    };

    return {
      range: range.toJSON(),
      animals: {
        total: animalsByType.reduce((n, r) => n + r.count, 0),
        byType: animalsByType,
        byStatus: animalsByStatus,
      },
      // One active planting per field is guaranteed by a unique index.
      fields: { total: fieldTotal, active: activePlantings },
      plantings: {
        active: activePlantings,
        byStatus: Object.values(PlantingStatus).map((status) => ({
          status,
          count: plantingCounts.get(status) ?? 0,
        })),
      },
      production: {
        totals: productionTotals
          .map((p) => ({ product: p.product, unit: p.unit, quantity: decimalToString(p.quantity) }))
          .sort((a, b) => a.product.localeCompare(b.product) || a.unit.localeCompare(b.unit)),
      },
      harvest: { totalKg: decimalToString(harvest.total), count: harvest.count },
      inventory: {
        lowStockCount,
        lowStockItems: lowStockItems.map((i) => ({
          id: i.id,
          name: i.name,
          unit: i.unit,
          currentQuantity: decimalToString(i.currentQuantity),
          minQuantity: decimalToString(i.minQuantity),
        })),
      },
      tasks: {
        total: tasksByStatus.TODO + tasksByStatus.IN_PROGRESS + tasksByStatus.DONE,
        byStatus: tasksByStatus,
        overdue,
      },
    };
  }

  async productionSeries(query: ReportRangeQueryDto): Promise<ProductionReportDto> {
    const range = ReportRange.resolve(query.from, query.to, this.now());
    const rows = await this.production.daily(range.from, range.to);

    // Group by product AND unit so different units are never mixed.
    const groups = new Map<
      string,
      { product: string; unit: string; byDay: Map<string, Prisma.Decimal> }
    >();
    for (const r of rows) {
      const key = `${r.product}\u0000${r.unit}`;
      const g = groups.get(key) ?? { product: r.product, unit: r.unit, byDay: new Map() };
      const day = formatDateOnly(r.date);
      g.byDay.set(day, (g.byDay.get(day) ?? new Prisma.Decimal(0)).plus(r.quantity));
      groups.set(key, g);
    }
    const days = range.eachDay();
    const series = [...groups.values()]
      .sort((a, b) => a.product.localeCompare(b.product) || a.unit.localeCompare(b.unit))
      .map((g) => ({
        product: g.product,
        unit: g.unit,
        total: decimalToString(sum([...g.byDay.values()])),
        points: days.map((date) => ({ date, quantity: decimalToString(g.byDay.get(date)) })),
      }));
    return { range: range.toJSON(), series };
  }

  async harvestSeries(query: ReportRangeQueryDto): Promise<HarvestReportDto> {
    const range = ReportRange.resolve(query.from, query.to, this.now());
    const rows = await this.repo.harvestDaily(range.from, range.to);
    const byDay = new Map(rows.map((r) => [formatDateOnly(r.date), r.quantity] as const));
    return {
      range: range.toJSON(),
      unit: 'KG',
      total: decimalToString(sum(rows.map((r) => r.quantity))),
      points: range.eachDay().map((date) => ({ date, quantity: decimalToString(byDay.get(date)) })),
    };
  }

  /**
   * FR-10 employee task report. Current state, no date range: completed =
   * DONE, open = TODO/IN_PROGRESS, overdue = open with dueDate before today
   * (UTC). Tasks without a dueDate are never overdue.
   */
  async employeeTasks(): Promise<EmployeeTaskReportDto> {
    const today = todayUtc(this.now());
    const rows = await this.repo.tasksByEmployee(today);
    const employees = rows.map((r) => ({
      id: r.id,
      name: r.fullName,
      email: r.email,
      role: r.role,
      active: r.isActive,
      totalAssigned: r.totalAssigned,
      completed: r.completed,
      open: r.open,
      overdue: r.overdue,
    }));
    const totals = { totalAssigned: 0, completed: 0, open: 0, overdue: 0 };
    for (const e of employees) {
      totals.totalAssigned += e.totalAssigned;
      totals.completed += e.completed;
      totals.open += e.open;
      totals.overdue += e.overdue;
    }
    return { asOf: formatDateOnly(today), employees, totals };
  }
}
