import { Module } from '@nestjs/common';
import { PrismaAnimalReportSource } from '../animals/animal-report.source';
import { AnimalsModule } from '../animals/animals.module';
import { ProductionModule } from '../production/production.module';
import { ANIMAL_REPORT_SOURCE } from './ports/animal-report.source';
import { ReportsController } from './reports.controller';
import { ReportsRepository } from './reports.repository';
import { ReportsService } from './reports.service';

/**
 * BE-08: dashboard and reports.
 * Animal counts come from BE-03 (AnimalsModule). Production totals come from
 * BE-04: ProductionModule exports PRODUCTION_REPORT_SOURCE
 * (see docs/api/reports.md).
 */
@Module({
  imports: [AnimalsModule, ProductionModule],
  controllers: [ReportsController],
  providers: [
    ReportsRepository,
    ReportsService,
    { provide: ANIMAL_REPORT_SOURCE, useExisting: PrismaAnimalReportSource },
  ],
})
export class ReportsModule {}
