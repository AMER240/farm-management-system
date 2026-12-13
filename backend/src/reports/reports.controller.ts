import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MANAGE_ROLES, Roles } from '../common/auth/roles.decorator';
import {
  HarvestReportDto,
  ProductionReportDto,
  ReportRangeQueryDto,
  SummaryReportDto,
} from './dto/report.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'ADMIN/MANAGER only' })
@ApiBadRequestResponse({ description: 'Invalid date, from > to, or range over 366 days' })
@Roles(...MANAGE_ROLES)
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
}
