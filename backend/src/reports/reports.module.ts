import { Module } from '@nestjs/common';
import { ANIMAL_REPORT_SOURCE, EmptyAnimalReportSource } from './ports/animal-report.source';
import {
  EmptyProductionReportSource,
  PRODUCTION_REPORT_SOURCE,
} from './ports/production-report.source';
import { ReportsController } from './reports.controller';
import { ReportsRepository } from './reports.repository';
import { ReportsService } from './reports.service';

/**
 * BE-08: dashboard and reports.
 * BE-03/BE-04 integration: replace the Empty* providers below with the
 * animals/production implementations of AnimalReportSource /
 * ProductionReportSource (see docs/api/reports.md).
 */
@Module({
  controllers: [ReportsController],
  providers: [
    ReportsRepository,
    ReportsService,
    { provide: ANIMAL_REPORT_SOURCE, useClass: EmptyAnimalReportSource },
    { provide: PRODUCTION_REPORT_SOURCE, useClass: EmptyProductionReportSource },
  ],
})
export class ReportsModule {}
