import { Module } from '@nestjs/common';
import { PrismaAnimalReportSource } from '../animals/animal-report.source';
import { AnimalsModule } from '../animals/animals.module';
import { ANIMAL_REPORT_SOURCE } from './ports/animal-report.source';
import {
  EmptyProductionReportSource,
  PRODUCTION_REPORT_SOURCE,
} from './ports/production-report.source';
import { ReportsController } from './reports.controller';
import { ReportsRepository } from './reports.repository';
import { ReportsService } from './reports.service';

/**
 * BE-08: dashboard and reports.
 * Animal counts come from BE-03 (AnimalsModule). BE-04 integration: replace
 * the EmptyProductionReportSource provider with the production implementation
 * of ProductionReportSource (see docs/api/reports.md).
 */
@Module({
  imports: [AnimalsModule],
  controllers: [ReportsController],
  providers: [
    ReportsRepository,
    ReportsService,
    { provide: ANIMAL_REPORT_SOURCE, useExisting: PrismaAnimalReportSource },
    { provide: PRODUCTION_REPORT_SOURCE, useClass: EmptyProductionReportSource },
  ],
})
export class ReportsModule {}
