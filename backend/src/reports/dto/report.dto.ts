import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
import { IsDateOnly } from '../../common/validation/date-only';
import { ExportFormat } from '../export/report-exporter';

export class ReportRangeQueryDto {
  @ApiPropertyOptional({
    example: '2026-11-07',
    description: 'YYYY-MM-DD (UTC). Default: to - 29 days',
  })
  @IsDateOnly()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-06',
    description: 'YYYY-MM-DD (UTC), inclusive. Default: today',
  })
  @IsDateOnly()
  @IsOptional()
  to?: string;
}

export class ReportExportQueryDto extends ReportRangeQueryDto {
  @ApiProperty({ enum: ExportFormat, example: ExportFormat.CSV })
  @IsEnum(ExportFormat)
  format: ExportFormat;
}

/** The employee task report is current state, so its export takes no range. */
export class TaskReportExportQueryDto extends PickType(ReportExportQueryDto, ['format']) {}

export class RangeDto {
  @ApiProperty({ example: '2026-11-07' }) from: string;
  @ApiProperty({ example: '2026-12-06' }) to: string;
  @ApiProperty({ example: 30 }) days: number;
}

class TypeCountDto {
  @ApiProperty({ example: 'COW' }) type: string;
  @ApiProperty({ example: 12 }) count: number;
}
class StatusCountDto {
  @ApiProperty({ example: 'ACTIVE' }) status: string;
  @ApiProperty({ example: 12 }) count: number;
}
class AnimalsSummaryDto {
  @ApiProperty({ example: 12 }) total: number;
  @ApiProperty({ type: [TypeCountDto] }) byType: TypeCountDto[];
  @ApiProperty({ type: [StatusCountDto] }) byStatus: StatusCountDto[];
}
class FieldsSummaryDto {
  @ApiProperty({ example: 4 }) total: number;
  @ApiProperty({ example: 3, description: 'Fields with an active (PLANTED/GROWING) planting' })
  active: number;
}
class PlantingsSummaryDto {
  @ApiProperty({ example: 3 }) active: number;
  @ApiProperty({
    type: [StatusCountDto],
    example: [
      { status: 'PLANTED', count: 1 },
      { status: 'GROWING', count: 2 },
      { status: 'HARVESTED', count: 5 },
      { status: 'CANCELLED', count: 0 },
    ],
  })
  byStatus: StatusCountDto[];
}
export class ProductTotalDto {
  @ApiProperty({ example: 'MILK' }) product: string;
  @ApiProperty({ example: 'LITER' }) unit: string;
  @ApiProperty({ example: '1520.5' }) quantity: string;
}
class ProductionSummaryDto {
  @ApiProperty({ type: [ProductTotalDto] }) totals: ProductTotalDto[];
}
class HarvestSummaryDto {
  @ApiProperty({ example: '8400.25' }) totalKg: string;
  @ApiProperty({ example: 3 }) count: number;
}
class LowStockItemDto {
  @ApiProperty({ example: '2b9f3c1d-7e6a-4f5b-8c9d-0e1f2a3b4c5d' }) id: string;
  @ApiProperty({ example: 'Dairy feed mix' }) name: string;
  @ApiProperty({ example: 'KG' }) unit: string;
  @ApiProperty({ example: '120' }) currentQuantity: string;
  @ApiProperty({ example: '500' }) minQuantity: string;
}
class InventorySummaryDto {
  @ApiProperty({ example: 1 }) lowStockCount: number;
  @ApiProperty({ type: [LowStockItemDto], description: `At most 50 items, by name` })
  lowStockItems: LowStockItemDto[];
}
class TaskStatusCountsDto {
  @ApiProperty({ example: 4 }) TODO: number;
  @ApiProperty({ example: 2 }) IN_PROGRESS: number;
  @ApiProperty({ example: 9 }) DONE: number;
}
class TasksSummaryDto {
  @ApiProperty({ example: 15 }) total: number;
  @ApiProperty({ type: TaskStatusCountsDto }) byStatus: TaskStatusCountsDto;
  @ApiProperty({ example: 1 }) overdue: number;
}

export class SummaryReportDto {
  @ApiProperty({ type: RangeDto }) range: RangeDto;
  @ApiProperty({ type: AnimalsSummaryDto }) animals: AnimalsSummaryDto;
  @ApiProperty({ type: FieldsSummaryDto }) fields: FieldsSummaryDto;
  @ApiProperty({ type: PlantingsSummaryDto }) plantings: PlantingsSummaryDto;
  @ApiProperty({ type: ProductionSummaryDto, description: 'Date filtered' })
  production: ProductionSummaryDto;
  @ApiProperty({ type: HarvestSummaryDto, description: 'Date filtered' })
  harvest: HarvestSummaryDto;
  @ApiProperty({ type: InventorySummaryDto }) inventory: InventorySummaryDto;
  @ApiProperty({ type: TasksSummaryDto }) tasks: TasksSummaryDto;
}

export class DailyPointDto {
  @ApiProperty({ example: '2026-12-01' }) date: string;
  @ApiProperty({ example: '42.5' }) quantity: string;
}

class ProductionSeriesDto {
  @ApiProperty({ example: 'MILK' }) product: string;
  @ApiProperty({ example: 'LITER' }) unit: string;
  @ApiProperty({ example: '1520.5' }) total: string;
  @ApiProperty({
    type: [DailyPointDto],
    description: 'One point per day of the range (zero-filled)',
  })
  points: DailyPointDto[];
}

export class ProductionReportDto {
  @ApiProperty({ type: RangeDto }) range: RangeDto;
  @ApiProperty({ type: [ProductionSeriesDto] }) series: ProductionSeriesDto[];
}

export class HarvestReportDto {
  @ApiProperty({ type: RangeDto }) range: RangeDto;
  @ApiProperty({ example: 'KG' }) unit: 'KG';
  @ApiProperty({ example: '8400.25' }) total: string;
  @ApiProperty({
    type: [DailyPointDto],
    description: 'One point per day of the range (zero-filled)',
  })
  points: DailyPointDto[];
}

export class EmployeeTaskStatsDto {
  @ApiProperty({ example: '7d9f1c2e-3b4a-4c5d-8e6f-0a1b2c3d4e5f' }) id: string;
  @ApiProperty({ example: 'Ali Worker' }) name: string;
  @ApiProperty({ example: 'worker@farm.local' }) email: string;
  @ApiProperty({ enum: Role, example: Role.WORKER }) role: Role;
  @ApiProperty({ example: true }) active: boolean;
  @ApiProperty({ example: 6, description: 'All tasks assigned to the employee' })
  totalAssigned: number;
  @ApiProperty({ example: 4, description: 'Tasks with status DONE' }) completed: number;
  @ApiProperty({ example: 2, description: 'Tasks with status TODO or IN_PROGRESS' })
  open: number;
  @ApiProperty({ example: 1, description: 'Open tasks whose dueDate is before asOf' })
  overdue: number;
}

class TaskReportTotalsDto {
  @ApiProperty({ example: 6 }) totalAssigned: number;
  @ApiProperty({ example: 4 }) completed: number;
  @ApiProperty({ example: 2 }) open: number;
  @ApiProperty({ example: 1 }) overdue: number;
}

export class EmployeeTaskReportDto {
  @ApiProperty({
    example: '2026-12-14',
    description: 'Today (UTC): the date overdue is measured against',
  })
  asOf: string;
  @ApiProperty({
    type: [EmployeeTaskStatsDto],
    description:
      'Every active user plus inactive users who still have assigned tasks, by name. ' +
      'Employees without tasks have zero counts.',
  })
  employees: EmployeeTaskStatsDto[];
  @ApiProperty({ type: TaskReportTotalsDto, description: 'Sums over all employees' })
  totals: TaskReportTotalsDto;
}
