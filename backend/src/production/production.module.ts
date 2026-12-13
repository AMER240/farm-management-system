import { Module } from '@nestjs/common';
import { AnimalsModule } from '../animals/animals.module';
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
    { provide: PRODUCTION_REPORT_SOURCE, useClass: PrismaProductionReportSource },
  ],
  exports: [PRODUCTION_REPORT_SOURCE],
})
export class ProductionModule {}
