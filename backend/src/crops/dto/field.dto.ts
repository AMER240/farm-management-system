import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ArchivableListQueryDto } from '../../common/archive/archive';
import { IsDecimalString } from '../../common/validation/decimal';
import { Trim } from '../../common/validation/query-transforms';

export const AREA_RULE = { scale: 2, maxIntegerDigits: 8, positive: true };

export class CreateFieldDto {
  @ApiProperty({ example: 'North Field', maxLength: 100 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: '12.50', description: 'Area in hectares (decimal string, > 0)' })
  @IsDecimalString(AREA_RULE)
  area: string;

  @ApiPropertyOptional({ example: 'Parcel 14, next to the barn', maxLength: 255 })
  @Trim()
  @IsString()
  @MaxLength(255)
  @IsOptional()
  location?: string;
}

export class UpdateFieldDto extends PartialType(CreateFieldDto) {}

export class ListFieldsQueryDto extends ArchivableListQueryDto {
  @ApiPropertyOptional({ description: 'Case-insensitive name search', example: 'north' })
  @Trim()
  @IsString()
  @IsOptional()
  search?: string;
}

export class ActivePlantingSummaryDto {
  @ApiProperty({ example: '6f1c8a2e-1d1b-4b8e-9a43-3c5e2f8d9a10' }) id: string;
  @ApiProperty({ example: 'Wheat' }) cropTypeName: string;
  @ApiProperty({ example: 'GROWING' }) status: string;
  @ApiProperty({ example: '2026-03-15' }) plantingDate: string;
  @ApiProperty({ example: '2026-07-13' }) expectedHarvestDate: string;
}

export class FieldResponseDto {
  @ApiProperty({ example: 'b3f8c2f4-0a9e-4a53-9a55-2f0b5f2c6c11' }) id: string;
  @ApiProperty({ example: 'North Field' }) name: string;
  @ApiProperty({ example: '12.5', description: 'Hectares' }) area: string;
  @ApiProperty({ example: 'Parcel 14, next to the barn', nullable: true }) location: string | null;
  @ApiProperty({ type: ActivePlantingSummaryDto, nullable: true })
  activePlanting: ActivePlantingSummaryDto | null;
  @ApiProperty({ example: false }) isArchived: boolean;
  @ApiProperty({ example: null, nullable: true, description: 'ISO timestamp, null when active' })
  archivedAt: string | null;
  @ApiProperty({ example: '2026-03-01T09:00:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-03-01T09:00:00.000Z' }) updatedAt: string;
}
