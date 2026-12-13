import type { DateOnly, DecimalString } from "./common";
import type { PlantingStatus } from "./crops";
import type { InventoryUnit } from "./inventory";
import type { TaskStatus } from "./tasks";

export interface ReportRange {
  from: DateOnly;
  to: DateOnly;
  days: number;
}

export interface SeriesPoint {
  date: DateOnly;
  quantity: DecimalString;
}

export interface SummaryReport {
  range: ReportRange;
  animals: {
    total: number;
    byType: { type: string; count: number }[];
    byStatus: { status: string; count: number }[];
  };
  fields: { total: number; active: number };
  plantings: {
    active: number;
    byStatus: { status: PlantingStatus; count: number }[];
  };
  production: {
    totals: { product: string; unit: string; quantity: DecimalString }[];
  };
  harvest: { totalKg: DecimalString; count: number };
  inventory: {
    /** Full count; lowStockItems holds at most 50. */
    lowStockCount: number;
    lowStockItems: {
      id: string;
      name: string;
      unit: InventoryUnit;
      currentQuantity: DecimalString;
      minQuantity: DecimalString;
    }[];
  };
  tasks: { total: number; byStatus: Record<TaskStatus, number>; overdue: number };
}

export interface HarvestReport {
  range: ReportRange;
  unit: "KG";
  total: DecimalString;
  points: SeriesPoint[];
}

export interface ProductionReport {
  range: ReportRange;
  series: {
    product: string;
    unit: string;
    total: DecimalString;
    points: SeriesPoint[];
  }[];
}
