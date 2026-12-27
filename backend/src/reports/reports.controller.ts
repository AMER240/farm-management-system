import { applyDecorators, Controller, Get, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../common/auth/auth.decorator';
import { MANAGE_ROLES } from '../common/auth/roles.decorator';
import {
  EmployeeTaskReportDto,
  HarvestReportDto,
  ProductionReportDto,
  ReportExportQueryDto,
  ReportRangeQueryDto,
  SummaryReportDto,
  TaskReportExportQueryDto,
} from './dto/report.dto';
import { ExportFormat, REPORT_EXPORTERS } from './export/report-exporter';
import {
  ReportTable,
  toEmployeeTaskTable,
  toHarvestTable,
  toProductionTable,
} from './export/report-table';
import { ReportsService } from './reports.service';

const ApiReportFile = (summary: string) =>
  applyDecorators(
    ApiOperation({ summary, description: 'Sent as an attachment.' }),
    ApiProduces('text/csv', 'text/html'),
    ApiOkResponse({ schema: { type: 'string', format: 'binary' } }),
  );

function toFile(table: ReportTable, format: ExportFormat): StreamableFile {
  const { content, contentType, fileName } = REPORT_EXPORTERS[format].export(table);
  return new StreamableFile(Buffer.from(content, 'utf8'), {
    type: contentType,
    disposition: `attachment; filename="${fileName}"`,
  });
}

@ApiTags('reports')
@ApiBadRequestResponse({ description: 'Invalid date, from > to, or range over 366 days' })
@Auth(...MANAGE_ROLES)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Dashboard summary',
    description:
      'Current-state counts (animals, fields, plantings, low stock, tasks) ignore the range. ' +
      'Production and harvest totals are filtered by from/to (inclusive, UTC; default last 30 days).',
  })
  @ApiOkResponse({ type: SummaryReportDto })
  summary(@Query() query: ReportRangeQueryDto): Promise<SummaryReportDto> {
    return this.reports.summary(query);
  }

  @Get('production')
  @ApiOperation({ summary: 'Daily production series grouped by product and unit' })
  @ApiOkResponse({ type: ProductionReportDto })
  production(@Query() query: ReportRangeQueryDto): Promise<ProductionReportDto> {
    return this.reports.productionSeries(query);
  }

  @Get('harvest')
  @ApiOperation({ summary: 'Daily harvest series in KG' })
  @ApiOkResponse({ type: HarvestReportDto })
  harvest(@Query() query: ReportRangeQueryDto): Promise<HarvestReportDto> {
    return this.reports.harvestSeries(query);
  }

  @Get('tasks')
  @ApiOperation({
    summary: 'Task completion and overdue tasks by employee (FR-10)',
    description:
      'Current state; from/to are not used. completed = DONE, open = TODO or IN_PROGRESS, ' +
      'overdue = open with dueDate before asOf (today, UTC). Tasks without a dueDate are never ' +
      'overdue. Lists every active user (zero counts when they have no tasks) and inactive ' +
      'users who still have assigned tasks, ordered by name.',
  })
  @ApiOkResponse({ type: EmployeeTaskReportDto })
  tasks(): Promise<EmployeeTaskReportDto> {
    return this.reports.employeeTasks();
  }

  @Get('production/export')
  @ApiReportFile('Download the daily production series')
  async exportProduction(@Query() query: ReportExportQueryDto): Promise<StreamableFile> {
    return toFile(toProductionTable(await this.reports.productionSeries(query)), query.format);
  }

  @Get('harvest/export')
  @ApiReportFile('Download the daily harvest series')
  async exportHarvest(@Query() query: ReportExportQueryDto): Promise<StreamableFile> {
    return toFile(toHarvestTable(await this.reports.harvestSeries(query)), query.format);
  }

  @Get('tasks/export')
  @ApiReportFile('Download the employee task report')
  async exportTasks(@Query() query: TaskReportExportQueryDto): Promise<StreamableFile> {
    return toFile(toEmployeeTaskTable(await this.reports.employeeTasks()), query.format);
  }
}
