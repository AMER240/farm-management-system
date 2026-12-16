import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { InventoryCategory, InventoryUnit } from '@prisma/client';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ArchivableListQueryDto } from '../../common/archive/archive';
import { IsDecimalString } from '../../common/validation/decimal';
import { ToBoolean, Trim } from '../../common/validation/query-transforms';

export const MIN_QUANTITY_RULE = { scale: 3, maxIntegerDigits: 11, positive: false };

export class CreateInventoryItemDto {
  @ApiProperty({ example: 'Dairy feed mix', maxLength: 100 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: InventoryCategory, example: InventoryCategory.FEED })
  @IsEnum(InventoryCategory)
  category: InventoryCategory;

  @ApiProperty({ enum: InventoryUnit, example: InventoryUnit.KG })
  @IsEnum(InventoryUnit)
  unit: InventoryUnit;

  @ApiPropertyOptional({
    example: '500',
    default: '0',
    description:
      'Low-stock threshold (decimal string >= 0). Opening balance is recorded with an IN movement.',
  })
  @IsDecimalString(MIN_QUANTITY_RULE)
  @IsOptional()
  minQuantity?: string;
}

/** currentQuantity is never writable: it changes only through stock movements. */
export class UpdateInventoryItemDto extends PartialType(CreateInventoryItemDto) {}

export class ListInventoryItemsQueryDto extends ArchivableListQueryDto {
  @ApiPropertyOptional({ enum: InventoryCategory })
  @IsEnum(InventoryCategory)
  @IsOptional()
  category?: InventoryCategory;

  @ApiPropertyOptional({ example: 'feed' })
  @Trim()
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by isLowStock. Archived items are never low stock.' })
  @ToBoolean()
  @IsBoolean()
  @IsOptional()
  lowStock?: boolean;
}

export class InventoryItemResponseDto {
  @ApiProperty({ example: '2b9f3c1d-7e6a-4f5b-8c9d-0e1f2a3b4c5d' }) id: string;
  @ApiProperty({ example: 'Dairy feed mix' }) name: string;
  @ApiProperty({ enum: InventoryCategory, example: InventoryCategory.FEED })
  category: InventoryCategory;
  @ApiProperty({ enum: InventoryUnit, example: InventoryUnit.KG }) unit: InventoryUnit;
  @ApiProperty({ example: '500' }) minQuantity: string;
  @ApiProperty({ example: '1250.5' }) currentQuantity: string;
  @ApiProperty({ example: false, description: 'Always false for archived items' })
  isLowStock: boolean;
  @ApiProperty({ example: false }) isArchived: boolean;
  @ApiProperty({ example: null, nullable: true, description: 'ISO timestamp, null when active' })
  archivedAt: string | null;
  @ApiProperty({ example: '2026-03-01T09:00:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-03-02T10:15:00.000Z' }) updatedAt: string;
}
