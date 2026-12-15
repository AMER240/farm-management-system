import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ArchivableListQueryDto } from '../../common/archive/archive';
import { Trim } from '../../common/validation/query-transforms';

export class CreateCropTypeDto {
  @ApiProperty({ example: 'Wheat', maxLength: 100 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 120, minimum: 1, maximum: 3650 })
  @IsInt()
  @Min(1)
  @Max(3650)
  expectedGrowthDays: number;
}

export class UpdateCropTypeDto extends PartialType(CreateCropTypeDto) {}

export class ListCropTypesQueryDto extends ArchivableListQueryDto {
  @ApiPropertyOptional({ example: 'whe' })
  @Trim()
  @IsString()
  @IsOptional()
  search?: string;
}

export class CropTypeResponseDto {
  @ApiProperty({ example: '0c8a7f55-3f0e-4a4e-8f9e-1f2b8b6f4b77' }) id: string;
  @ApiProperty({ example: 'Wheat' }) name: string;
  @ApiProperty({ example: 120 }) expectedGrowthDays: number;
  @ApiProperty({ example: false }) isArchived: boolean;
  @ApiProperty({ example: null, nullable: true, description: 'ISO timestamp, null when active' })
  archivedAt: string | null;
  @ApiProperty({ example: '2026-03-01T09:00:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-03-01T09:00:00.000Z' }) updatedAt: string;
}
