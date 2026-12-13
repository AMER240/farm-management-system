import { Module } from '@nestjs/common';
import { PrismaAnimalReportSource } from './animal-report.source';
import { AnimalsController } from './animals.controller';
import {
  ANIMALS_REPOSITORY,
  HEALTH_RECORDS_REPOSITORY,
  PrismaAnimalsRepository,
  PrismaHealthRecordsRepository,
} from './animals.repository';
import { AnimalsService } from './animals.service';
import { HealthRecordsController } from './health-records.controller';
import { HealthRecordsService } from './health-records.service';

/**
 * BE-03: animals and health records. Exports AnimalsService (getDomainAnimal
 * for nested modules such as BE-04 production) and the reports port adapter.
 */
@Module({
  controllers: [AnimalsController, HealthRecordsController],
  providers: [
    { provide: ANIMALS_REPOSITORY, useClass: PrismaAnimalsRepository },
    { provide: HEALTH_RECORDS_REPOSITORY, useClass: PrismaHealthRecordsRepository },
    AnimalsService,
    HealthRecordsService,
    PrismaAnimalReportSource,
  ],
  exports: [AnimalsService, ANIMALS_REPOSITORY, PrismaAnimalReportSource],
})
export class AnimalsModule {}
