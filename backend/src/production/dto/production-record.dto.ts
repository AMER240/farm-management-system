import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { ProductionUnit, ProductType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { IsDateOnly } from '../../common/validation/date-only';
import { IsDecimalString } from '../../common/validation/decimal';
import { Trim } from '../../common/validation/query-transforms';

/** Matches ProductionRecord.quantity Decimal(12, 3). */
export const PRODUCTION_QUANTITY_RULE = { scale: 3, maxIntegerDigits: 9, positive: true };

export class CreateProductionRecordDto {
  @ApiProperty({
    enum: ProductType,
    example: ProductType.MILK,
    description: 'MILK for COW/SHEEP/GOAT, EGGS for CHICKEN',
  })
  @IsEnum(ProductType)
  productType: ProductType;

  @ApiProperty({
    example: '12.500',
    description: 'Decimal string > 0 (at most 3 decimals); a whole number for EGGS',
  })
  @IsDecimalString(PRODUCTION_QUANTITY_RULE)
  quantity: string;

  @ApiPropertyOptional({
    enum: ProductionUnit,
    example: ProductionUnit.LITER,
    description: 'Optional; fixed by the product (MILK = LITER, EGGS = PIECE). Must match if sent.',
  })
  @IsEnum(ProductionUnit)
  @IsOptional()
  unit?: ProductionUnit;

  @ApiProperty({ example: '2026-12-12', description: 'Production day (UTC), not in the future' })
  @IsDateOnly()
  recordDate: string;

  @ApiPropertyOptional({ example: 'Morning milking', maxLength: 1000, nullable: true })
  @Trim()
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  notes?: string | null;
}

/** Any subset of the create fields; `notes: null` clears the note. */
export class UpdateProductionRecordDto extends PartialType(CreateProductionRecordDto) {}

export class ListProductionRecordsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ProductType })
  @IsEnum(ProductType)
  @IsOptional()
  productType?: ProductType;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'recordDate on/after this UTC day' })
  @IsDateOnly()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'recordDate on/before this UTC day' })
  @IsDateOnly()
  @IsOptional()
  to?: string;
}

export class ProductionRecordResponseDto {
  @ApiProperty({ example: '0f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2910' }) id: string;
  @ApiProperty({ example: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d' }) animalId: string;
  @ApiProperty({ enum: ProductType, example: ProductType.MILK }) productType: ProductType;
  @ApiProperty({ example: '12.5', description: 'Decimal string' }) quantity: string;
  @ApiProperty({ enum: ProductionUnit, example: ProductionUnit.LITER }) unit: ProductionUnit;
  @ApiProperty({ example: '2026-12-12' }) recordDate: string;
  @ApiProperty({ example: 'Morning milking', nullable: true, type: String }) notes: string | null;
  @ApiProperty({ example: '2026-12-12T08:30:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-12-12T08:30:00.000Z' }) updatedAt: string;
}

export class ProductionTotalDto {
  @ApiProperty({ enum: ProductType, example: ProductType.MILK }) productType: ProductType;
  @ApiProperty({ enum: ProductionUnit, example: ProductionUnit.LITER }) unit: ProductionUnit;
  @ApiProperty({ example: '84.5', description: 'Decimal string' }) quantity: string;
  @ApiProperty({ example: 7, description: 'Number of records summed' }) records: number;
}

export class ProductionSummaryQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01', description: 'recordDate on/after this UTC day' })
  @IsDateOnly()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'recordDate on/before this UTC day' })
  @IsDateOnly()
  @IsOptional()
  to?: string;
}

export class ProductionSummaryResponseDto {
  @ApiProperty({ example: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d' }) animalId: string;
  @ApiProperty({
    type: [ProductionTotalDto],
    description: 'One total per product AND unit; units are never mixed',
  })
  totals: ProductionTotalDto[];
}
