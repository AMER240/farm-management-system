import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { IsDateOnly } from '../../common/validation/date-only';
import { IsDecimalString } from '../../common/validation/decimal';
import { Trim } from '../../common/validation/query-transforms';

export const HARVEST_QUANTITY_RULE = { scale: 3, maxIntegerDigits: 9, positive: true };

export class CreateHarvestDto {
  @ApiProperty({ example: '1250.500', description: 'Kilograms, decimal string > 0' })
  @IsDecimalString(HARVEST_QUANTITY_RULE)
  quantity: string;

  @ApiProperty({ example: '2026-07-15', description: 'Between plantingDate and today (UTC)' })
  @IsDateOnly()
  harvestDate: string;

  @ApiPropertyOptional({ example: 'First pass, good quality', maxLength: 1000 })
  @Trim()
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  notes?: string;
}

export class HarvestResponseDto {
  @ApiProperty({ example: '9a2d4c1e-5b3f-4e8a-a1c2-7d6e5f4a3b21' }) id: string;
  @ApiProperty({ example: '6f1c8a2e-1d1b-4b8e-9a43-3c5e2f8d9a10' }) plantingId: string;
  @ApiProperty({ example: '1250.5', description: 'KG' }) quantity: string;
  @ApiProperty({ example: 'KG' }) unit: 'KG';
  @ApiProperty({ example: '2026-07-15' }) harvestDate: string;
  @ApiProperty({ example: 'First pass, good quality', nullable: true }) notes: string | null;
  @ApiProperty({ example: '2026-07-15T16:30:00.000Z' }) createdAt: string;
}
