import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PlantingStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { IsDateOnly } from '../../common/validation/date-only';
import { Trim } from '../../common/validation/query-transforms';

export class CreatePlantingDto {
  @ApiProperty({ example: 'b3f8c2f4-0a9e-4a53-9a55-2f0b5f2c6c11' })
  @IsUUID()
  fieldId: string;

  @ApiProperty({ example: '0c8a7f55-3f0e-4a4e-8f9e-1f2b8b6f4b77' })
  @IsUUID()
  cropTypeId: string;

  @ApiProperty({ example: '2026-03-15', description: 'YYYY-MM-DD' })
  @IsDateOnly()
  plantingDate: string;

  @ApiPropertyOptional({
    example: '2026-07-13',
    description: 'YYYY-MM-DD, >= plantingDate. Defaults to plantingDate + crop expectedGrowthDays.',
  })
  @IsDateOnly()
  @IsOptional()
  expectedHarvestDate?: string;

  @ApiPropertyOptional({ example: 'Certified seed, lot 42', maxLength: 1000 })
  @Trim()
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  notes?: string;
}

export class UpdatePlantingDto {
  @ApiPropertyOptional({ example: '2026-03-16' })
  @IsDateOnly()
  @IsOptional()
  plantingDate?: string;

  @ApiPropertyOptional({ example: '2026-07-20' })
  @IsDateOnly()
  @IsOptional()
  expectedHarvestDate?: string;

  @ApiPropertyOptional({
    enum: [PlantingStatus.PLANTED, PlantingStatus.GROWING, PlantingStatus.CANCELLED],
    example: PlantingStatus.GROWING,
    description: 'PLANTED -> GROWING -> (harvest) ; PLANTED/GROWING -> CANCELLED',
  })
  @IsEnum(PlantingStatus)
  @IsOptional()
  status?: PlantingStatus;

  @ApiPropertyOptional({ example: 'Irrigated twice a week', nullable: true, maxLength: 1000 })
  @Trim()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  notes?: string | null;
}

export class ListPlantingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsUUID() @IsOptional() fieldId?: string;
  @ApiPropertyOptional() @IsUUID() @IsOptional() cropTypeId?: string;

  @ApiPropertyOptional({ enum: PlantingStatus })
  @IsEnum(PlantingStatus)
  @IsOptional()
  status?: PlantingStatus;

  @ApiPropertyOptional({ example: '2026-01-01', description: 'plantingDate >= from' })
  @IsDateOnly()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'plantingDate <= to' })
  @IsDateOnly()
  @IsOptional()
  to?: string;
}

class RefDto {
  @ApiProperty({ example: 'b3f8c2f4-0a9e-4a53-9a55-2f0b5f2c6c11' }) id: string;
  @ApiProperty({ example: 'North Field' }) name: string;
}

export class PlantingResponseDto {
  @ApiProperty({ example: '6f1c8a2e-1d1b-4b8e-9a43-3c5e2f8d9a10' }) id: string;
  @ApiProperty({ type: RefDto }) field: RefDto;
  @ApiProperty({
    type: RefDto,
    example: { id: '0c8a7f55-3f0e-4a4e-8f9e-1f2b8b6f4b77', name: 'Wheat' },
  })
  cropType: RefDto;
  @ApiProperty({ example: '2026-03-15' }) plantingDate: string;
  @ApiProperty({ example: '2026-07-13' }) expectedHarvestDate: string;
  @ApiProperty({ enum: PlantingStatus, example: PlantingStatus.GROWING }) status: PlantingStatus;
  @ApiProperty({ example: 'Certified seed, lot 42', nullable: true }) notes: string | null;
  @ApiProperty({ example: 0 }) harvestCount: number;
  @ApiProperty({ example: '0', description: 'Sum of harvest quantities in KG' })
  totalHarvestKg: string;
  @ApiProperty({ example: '2026-03-15T08:00:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-03-15T08:00:00.000Z' }) updatedAt: string;
}
