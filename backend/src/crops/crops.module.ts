import { Module } from '@nestjs/common';
import { CropTypesController } from './crop-types.controller';
import { CropTypesRepository } from './crop-types.repository';
import { CropTypesService } from './crop-types.service';
import { FieldsController } from './fields.controller';
import { FieldsRepository } from './fields.repository';
import { FieldsService } from './fields.service';
import { PlantingsController } from './plantings.controller';
import { PlantingsRepository } from './plantings.repository';
import { PlantingsService } from './plantings.service';

/** BE-05: fields, crop types, plantings and harvests. */
@Module({
  controllers: [FieldsController, CropTypesController, PlantingsController],
  providers: [
    FieldsRepository,
    CropTypesRepository,
    PlantingsRepository,
    FieldsService,
    CropTypesService,
    PlantingsService,
  ],
})
export class CropsModule {}
