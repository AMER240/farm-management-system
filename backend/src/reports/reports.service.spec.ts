import { BadRequestException } from '@nestjs/common';
import {
  InventoryCategory,
  InventoryUnit,
  PlantingStatus,
  Prisma,
  Role,
  TaskStatus,
} from '@prisma/client';
import { parseDateOnly } from '../common/validation/date-only';
import { ReportRange } from './domain/report-range';
import { EmptyAnimalReportSource } from './ports/animal-report.source';
import {
  EmptyProductionReportSource,
  ProductionReportSource,
} from './ports/production-report.source';
import { ReportsRepository } from './reports.repository';
import { ReportsService } from './reports.service';

const D = (v: string | number) => new Prisma.Decimal(v);
const NOW = new Date('2026-12-06T22:00:00Z');

describe('ReportRange', () => {
  it('defaults to the last 30 days (inclusive, UTC)', () => {
    expect(ReportRange.resolve(undefined, undefined, NOW).toJSON()).toEqual({
      from: '2026-11-07',
      to: '2026-12-06',
      days: 30,
    });
  });

  it('defaults from relative to an explicit to', () => {
    expect(ReportRange.resolve(undefined, '2026-03-30', NOW).toJSON().from).toBe('2026-03-01');
  });

  it('accepts a single-day and a 366-day range', () => {
    expect(ReportRange.resolve('2026-01-01', '2026-01-01', NOW).days).toBe(1);
    expect(ReportRange.resolve('2024-01-01', '2024-12-31', NOW).days).toBe(366);
  });

  it('rejects ranges over 366 days and from > to', () => {
    expect(() => ReportRange.resolve('2025-01-01', '2026-01-02', NOW)).toThrow(BadRequestException);
    expect(() => ReportRange.resolve('2026-02-02', '2026-02-01', NOW)).toThrow(BadRequestException);
  });

  it('lists every day of the range', () => {
    expect(ReportRange.resolve('2026-02-27', '2026-03-02', NOW).eachDay()).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
  });
});

function repoMock(overrides: Partial<Record<keyof ReportsRepository, unknown>> = {}) {
  return {
    countFields: jest.fn().mockResolvedValue(0),
    plantingsByStatus: jest.fn().mockResolvedValue(new Map()),
    harvestTotal: jest.fn().mockResolvedValue({ total: D(0), count: 0 }),
    harvestDaily: jest.fn().mockResolvedValue([]),
    lowStock: jest.fn().mockResolvedValue([[], 0]),
    tasksByStatus: jest.fn().mockResolvedValue(new Map()),
    countOverdueTasks: jest.fn().mockResolvedValue(0),
    tasksByEmployee: jest.fn().mockResolvedValue([]),
    ...overrides,
  } as unknown as jest.Mocked<ReportsRepository>;
}

describe('ReportsService', () => {
  it('returns zeros and empty arrays for an empty database', async () => {
    const service = new ReportsService(
      repoMock(),
      new EmptyAnimalReportSource(),
      new EmptyProductionReportSource(),
    );
    service.now = () => NOW;
    const res = await service.summary({});
    expect(res).toEqual({
      range: { from: '2026-11-07', to: '2026-12-06', days: 30 },
      animals: { total: 0, byType: [], byStatus: [] },
      fields: { total: 0, active: 0 },
      plantings: {
        active: 0,
        byStatus: [
          { status: 'PLANTED', count: 0 },
          { status: 'GROWING', count: 0 },
          { status: 'HARVESTED', count: 0 },
          { status: 'CANCELLED', count: 0 },
        ],
      },
      production: { totals: [] },
      harvest: { totalKg: '0', count: 0 },
      inventory: { lowStockCount: 0, lowStockItems: [] },
      tasks: { total: 0, byStatus: { TODO: 0, IN_PROGRESS: 0, DONE: 0 }, overdue: 0 },
    });
  });

  it('aggregates known totals', async () => {
    const repo = repoMock({
      countFields: jest.fn().mockResolvedValue(3),
      plantingsByStatus: jest.fn().mockResolvedValue(
        new Map([
          [PlantingStatus.PLANTED, 1],
          [PlantingStatus.GROWING, 1],
          [PlantingStatus.HARVESTED, 4],
        ]),
      ),
      harvestTotal: jest.fn().mockResolvedValue({ total: D('1500.250'), count: 2 }),
      lowStock: jest.fn().mockResolvedValue([
        [
          {
            id: 'i1',
            name: 'Feed',
            unit: InventoryUnit.KG,
            category: InventoryCategory.FEED,
            currentQuantity: D(5),
            minQuantity: D(10),
          },
        ],
        1,
      ]),
      tasksByStatus: jest.fn().mockResolvedValue(
        new Map([
          [TaskStatus.TODO, 2],
          [TaskStatus.DONE, 3],
        ]),
      ),
      countOverdueTasks: jest.fn().mockResolvedValue(1),
    });
    const production: ProductionReportSource = {
      totals: jest.fn().mockResolvedValue([
        { product: 'MILK', unit: 'LITER', quantity: D('120.5') },
        { product: 'EGG', unit: 'PIECE', quantity: D(30) },
      ]),
      daily: jest.fn(),
    };
    const animals = {
      countByType: jest.fn().mockResolvedValue([
        { type: 'COW', count: 4 },
        { type: 'CHICKEN', count: 20 },
      ]),
      countByStatus: jest.fn().mockResolvedValue([{ status: 'ACTIVE', count: 24 }]),
    };
    const service = new ReportsService(repo, animals, production);
    service.now = () => NOW;

    const res = await service.summary({ from: '2026-12-01', to: '2026-12-06' });

    expect(repo.harvestTotal).toHaveBeenCalledWith(
      parseDateOnly('2026-12-01'),
      parseDateOnly('2026-12-06'),
    );
    expect(repo.countOverdueTasks).toHaveBeenCalledWith(parseDateOnly('2026-12-06'));
    expect(res.animals.total).toBe(24);
    expect(res.fields).toEqual({ total: 3, active: 2 });
    expect(res.plantings.active).toBe(2);
    expect(res.production.totals).toEqual([
      { product: 'EGG', unit: 'PIECE', quantity: '30' },
      { product: 'MILK', unit: 'LITER', quantity: '120.5' },
    ]);
    expect(res.harvest).toEqual({ totalKg: '1500.25', count: 2 });
    expect(res.inventory.lowStockItems[0]).toEqual({
      id: 'i1',
      name: 'Feed',
      unit: 'KG',
      currentQuantity: '5',
      minQuantity: '10',
    });
    expect(res.tasks).toEqual({
      total: 5,
      byStatus: { TODO: 2, IN_PROGRESS: 0, DONE: 3 },
      overdue: 1,
    });
  });

  it('builds zero-filled daily harvest series', async () => {
    const repo = repoMock({
      harvestDaily: jest.fn().mockResolvedValue([
        { date: parseDateOnly('2026-12-02'), quantity: D('10.5') },
        { date: parseDateOnly('2026-12-04'), quantity: D(4) },
      ]),
    });
    const service = new ReportsService(
      repo,
      new EmptyAnimalReportSource(),
      new EmptyProductionReportSource(),
    );
    const res = await service.harvestSeries({ from: '2026-12-01', to: '2026-12-04' });
    expect(res.total).toBe('14.5');
    expect(res.points).toEqual([
      { date: '2026-12-01', quantity: '0' },
      { date: '2026-12-02', quantity: '10.5' },
      { date: '2026-12-03', quantity: '0' },
      { date: '2026-12-04', quantity: '4' },
    ]);
  });

  it('never mixes units in production series', async () => {
    const production: ProductionReportSource = {
      totals: jest.fn(),
      daily: jest.fn().mockResolvedValue([
        { date: parseDateOnly('2026-12-01'), product: 'MILK', unit: 'LITER', quantity: D(10) },
        { date: parseDateOnly('2026-12-01'), product: 'MILK', unit: 'KG', quantity: D(2) },
        { date: parseDateOnly('2026-12-02'), product: 'MILK', unit: 'LITER', quantity: D(5) },
      ]),
    };
    const service = new ReportsService(repoMock(), new EmptyAnimalReportSource(), production);
    const res = await service.productionSeries({ from: '2026-12-01', to: '2026-12-02' });
    expect(res.series).toEqual([
      {
        product: 'MILK',
        unit: 'KG',
        total: '2',
        points: [
          { date: '2026-12-01', quantity: '2' },
          { date: '2026-12-02', quantity: '0' },
        ],
      },
      {
        product: 'MILK',
        unit: 'LITER',
        total: '15',
        points: [
          { date: '2026-12-01', quantity: '10' },
          { date: '2026-12-02', quantity: '5' },
        ],
      },
    ]);
  });

  describe('employee task report', () => {
    const counts = (name: string, c: Partial<Record<string, number>>) => ({
      id: `id-${name}`,
      fullName: name,
      email: `${name.toLowerCase()}@farm.local`,
      role: Role.WORKER,
      isActive: true,
      totalAssigned: 0,
      completed: 0,
      open: 0,
      overdue: 0,
      ...c,
    });

    it('returns an empty list and zero totals for an empty dataset', async () => {
      const repo = repoMock();
      const service = new ReportsService(
        repo,
        new EmptyAnimalReportSource(),
        new EmptyProductionReportSource(),
      );
      service.now = () => NOW;
      expect(await service.employeeTasks()).toEqual({
        asOf: '2026-12-06',
        employees: [],
        totals: { totalAssigned: 0, completed: 0, open: 0, overdue: 0 },
      });
      expect(repo.tasksByEmployee).toHaveBeenCalledWith(parseDateOnly('2026-12-06'));
    });

    it('maps per-employee counts (API names) and sums the totals', async () => {
      const repo = repoMock({
        tasksByEmployee: jest
          .fn()
          .mockResolvedValue([
            counts('Ayse', { totalAssigned: 5, completed: 3, open: 2, overdue: 1 }),
            { ...counts('Mehmet', {}), isActive: false, totalAssigned: 1, open: 1, overdue: 1 },
            counts('Zeynep', {}),
          ]),
      });
      const service = new ReportsService(
        repo,
        new EmptyAnimalReportSource(),
        new EmptyProductionReportSource(),
      );
      service.now = () => NOW;
      const res = await service.employeeTasks();
      expect(res.employees[0]).toEqual({
        id: 'id-Ayse',
        name: 'Ayse',
        email: 'ayse@farm.local',
        role: Role.WORKER,
        active: true,
        totalAssigned: 5,
        completed: 3,
        open: 2,
        overdue: 1,
      });
      expect(res.employees[1]).toMatchObject({ name: 'Mehmet', active: false });
      expect(res.employees[2]).toMatchObject({ name: 'Zeynep', totalAssigned: 0, overdue: 0 });
      expect(res.totals).toEqual({ totalAssigned: 6, completed: 3, open: 3, overdue: 2 });
    });
  });
});
