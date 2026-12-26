import {
  EmployeeTaskReportDto,
  HarvestReportDto,
  ProductionReportDto,
  RangeDto,
} from '../dto/report.dto';

/** Format-independent content of an export: what is written, not how. */
export interface ReportTable {
  title: string;
  /** Without extension; the exporter adds the one of its format. */
  fileName: string;
  columns: string[];
  rows: string[][];
}

const period = (range: RangeDto): string => `${range.from}_${range.to}`;

export function toHarvestTable(report: HarvestReportDto): ReportTable {
  return {
    title: `Harvest ${report.range.from} - ${report.range.to}`,
    fileName: `harvest_${period(report.range)}`,
    columns: ['Date', `Quantity (${report.unit})`],
    rows: report.points.map((p) => [p.date, p.quantity]),
  };
}

/** One row per day, product and unit, so different units are never mixed. */
export function toProductionTable(report: ProductionReportDto): ReportTable {
  return {
    title: `Production ${report.range.from} - ${report.range.to}`,
    fileName: `production_${period(report.range)}`,
    columns: ['Date', 'Product', 'Unit', 'Quantity'],
    rows: report.series.flatMap((s) =>
      s.points.map((p) => [p.date, s.product, s.unit, p.quantity]),
    ),
  };
}

export function toEmployeeTaskTable(report: EmployeeTaskReportDto): ReportTable {
  return {
    title: `Employee tasks ${report.asOf}`,
    fileName: `employee-tasks_${report.asOf}`,
    columns: ['Employee', 'Email', 'Role', 'Active', 'Assigned', 'Completed', 'Open', 'Overdue'],
    rows: report.employees.map((e) => [
      e.name,
      e.email,
      e.role,
      e.active ? 'yes' : 'no',
      String(e.totalAssigned),
      String(e.completed),
      String(e.open),
      String(e.overdue),
    ]),
  };
}
