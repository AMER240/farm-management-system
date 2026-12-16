import { todayUtc } from "@/lib/format";
import type {
  HarvestReport,
  ProductionReport,
  ReportRange,
  SeriesPoint,
  SummaryReport,
  TaskCounts,
  TaskReport,
} from "@/types/reports";
import * as data from "./fixtures";
import { getMockTasks } from "./tasks";
import { MockError } from "./mock-error";

const DAY_MS = 24 * 60 * 60 * 1000;

const toDateOnly = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Same rules as the backend: last 30 days by default, at most 366. */
function resolveRange(query: URLSearchParams): ReportRange {
  const to = query.get("to") ?? todayUtc();
  const from = query.get("from") ?? toDateOnly(Date.parse(to) - 29 * DAY_MS);
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days < 1) throw new MockError(400, "from must be on or before to");
  if (days > 366) throw new MockError(400, "Date range cannot exceed 366 days");
  return { from, to, days };
}

// Demo totals are small enough for plain numbers. Application code must not do this.
const sum = (points: SeriesPoint[]) =>
  String(points.reduce((total, point) => total + Number(point.quantity), 0));

/** One point per day. The day of the month picks the value, so reloads show the same data. */
function dailyPoints(range: ReportRange, quantityOn: (day: number) => number): SeriesPoint[] {
  return Array.from({ length: range.days }, (_, index) => {
    const date = toDateOnly(Date.parse(range.from) + index * DAY_MS);
    return { date, quantity: String(quantityOn(Number(date.slice(8)))) };
  });
}

const harvestPoints = (range: ReportRange) =>
  dailyPoints(range, (day) => (day % 9 === 0 ? day * 55.5 : 0));

export function harvestReport(query: URLSearchParams): HarvestReport {
  const range = resolveRange(query);
  const points = harvestPoints(range);
  return { range, unit: "KG", total: sum(points), points };
}

export function productionReport(query: URLSearchParams): ProductionReport {
  const range = resolveRange(query);
  const eggs = dailyPoints(range, (day) => 18 + (day % 5));
  const milk = dailyPoints(range, (day) => 38 + (day % 7) * 1.5);
  return {
    range,
    series: [
      { product: "EGGS", unit: "PIECE", total: sum(eggs), points: eggs },
      { product: "MILK", unit: "LITER", total: sum(milk), points: milk },
    ],
  };
}

function countBy<T>(items: T[], keyOf: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
  return counts;
}

export function summaryReport(query: URLSearchParams): SummaryReport {
  const range = resolveRange(query);
  const harvested = harvestPoints(range);
  const plantingCounts = countBy(data.plantings, (p) => p.status);
  const taskCounts = countBy(data.tasks, (t) => t.status);
  const active = data.fields.filter((f) => f.activePlanting).length;
  const lowStockItems = data.inventoryItems.filter((i) => i.isLowStock);

  return {
    range,
    animals: {
      total: data.animals.length,
      byType: [...countBy(data.animals, (a) => a.type)].map(([type, count]) => ({ type, count })),
      byStatus: [...countBy(data.animals, (a) => a.status)].map(([status, count]) => ({
        status,
        count,
      })),
    },
    fields: { total: data.fields.length, active },
    plantings: {
      active,
      byStatus: (["PLANTED", "GROWING", "HARVESTED", "CANCELLED"] as const).map((status) => ({
        status,
        count: plantingCounts.get(status) ?? 0,
      })),
    },
    production: {
      totals: productionReport(query).series.map(({ product, unit, total }) => ({
        product,
        unit,
        quantity: total,
      })),
    },
    harvest: {
      totalKg: sum(harvested),
      count: harvested.filter((point) => point.quantity !== "0").length,
    },
    inventory: {
      lowStockCount: lowStockItems.length,
      lowStockItems: lowStockItems.map(({ id, name, unit, currentQuantity, minQuantity }) => ({
        id,
        name,
        unit,
        currentQuantity,
        minQuantity,
      })),
    },
    tasks: {
      total: data.tasks.length,
      byStatus: {
        TODO: taskCounts.get("TODO") ?? 0,
        IN_PROGRESS: taskCounts.get("IN_PROGRESS") ?? 0,
        DONE: taskCounts.get("DONE") ?? 0,
      },
      overdue: data.tasks.filter((t) => t.isOverdue).length,
    },
  };
}

/** Same counting rules as GET /reports/tasks (docs/api/reports.md). */
export function tasksReport(): TaskReport {
  const asOf = todayUtc();
  const tasks = getMockTasks();
  const countsFor = (userId: string): TaskCounts => {
    const own = tasks.filter((task) => task.assignedTo.id === userId);
    const open = own.filter((task) => task.status !== "DONE");
    return {
      totalAssigned: own.length,
      completed: own.length - open.length,
      open: open.length,
      overdue: open.filter((task) => task.dueDate !== null && task.dueDate < asOf).length,
    };
  };
  const employees = data.users
    .map(({ id, name, email, role, active }) => ({ id, name, email, role, active, ...countsFor(id) }))
    .filter((employee) => employee.active || employee.totalAssigned > 0)
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  const total = (key: keyof TaskCounts) => employees.reduce((sum, e) => sum + e[key], 0);
  return {
    asOf,
    employees,
    totals: {
      totalAssigned: total("totalAssigned"),
      completed: total("completed"),
      open: total("open"),
      overdue: total("overdue"),
    },
  };
}
