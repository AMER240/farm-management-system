import { Module } from '@nestjs/common';
import { AnimalsModule } from '../animals/animals.module';
import { SlowQueryLoggingProductionReportSource } from '../reports/ports/production-report-source.decorator';
import { PRODUCTION_REPORT_SOURCE } from '../reports/ports/production-report.source';
import { ProductionStrategyRegistry } from './domain/production-strategy.registry';
import { ProductionController } from './production.controller';
import { PrismaProductionReportSource } from './production-report.source';
import { ProductionRepository } from './production.repository';
import { ProductionService } from './production.service';

/** BE-04: animal production records (milk, eggs) and the production report source. */
@Module({
  imports: [AnimalsModule],
  controllers: [ProductionController],
  providers: [
    ProductionRepository,
    ProductionService,
    { provide: ProductionStrategyRegistry, useFactory: () => new ProductionStrategyRegistry() },
    PrismaProductionReportSource,
    {
      // Reports ask for the port and get the Prisma source wrapped in the logging decorator.
      provide: PRODUCTION_REPORT_SOURCE,
      inject: [PrismaProductionReportSource],
      useFactory: (source: PrismaProductionReportSource) =>
        new SlowQueryLoggingProductionReportSource(source),
    },
  ],
  exports: [PRODUCTION_REPORT_SOURCE],
})
export class ProductionModule {}
