import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InventoryUnit, StockMovementType } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { IsDateOnly } from '../../common/validation/date-only';
import { IsDecimalString } from '../../common/validation/decimal';
import { Trim } from '../../common/validation/query-transforms';

export const MOVEMENT_QUANTITY_RULE = { scale: 3, maxIntegerDigits: 11, positive: true };

export class CreateStockMovementDto {
  @ApiProperty({ example: '2b9f3c1d-7e6a-4f5b-8c9d-0e1f2a3b4c5d' })
  @IsUUID()
  itemId: string;

  @ApiProperty({ enum: StockMovementType, example: StockMovementType.IN })
  @IsEnum(StockMovementType)
  type: StockMovementType;

  @ApiProperty({
    example: '250.000',
    description: 'Decimal string > 0; whole number for PIECE items',
  })
  @IsDecimalString(MOVEMENT_QUANTITY_RULE)
  quantity: string;

  @ApiProperty({ example: 'Opening balance', maxLength: 500 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}

export class ListStockMovementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsUUID() @IsOptional() itemId?: string;

  @ApiPropertyOptional({ enum: StockMovementType })
  @IsEnum(StockMovementType)
  @IsOptional()
  type?: StockMovementType;

  @ApiPropertyOptional({ example: '2026-03-01', description: 'createdAt on/after this UTC day' })
  @IsDateOnly()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ example: '2026-03-31', description: 'createdAt on/before this UTC day' })
  @IsDateOnly()
  @IsOptional()
  to?: string;
}

class MovementItemRefDto {
  @ApiProperty({ example: '2b9f3c1d-7e6a-4f5b-8c9d-0e1f2a3b4c5d' }) id: string;
  @ApiProperty({ example: 'Dairy feed mix' }) name: string;
  @ApiProperty({ enum: InventoryUnit, example: InventoryUnit.KG }) unit: InventoryUnit;
}

class UserRefDto {
  @ApiProperty({ example: '7c1e2d3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f' }) id: string;
  @ApiProperty({ example: 'Farm Manager' }) fullName: string;
}

export class StockMovementResponseDto {
  @ApiProperty({ example: '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a' }) id: string;
  @ApiProperty({ type: MovementItemRefDto }) item: MovementItemRefDto;
  @ApiProperty({ enum: StockMovementType, example: StockMovementType.IN }) type: StockMovementType;
  @ApiProperty({ example: '250' }) quantity: string;
  @ApiProperty({ example: '1250.5', description: 'Item balance right after this movement' })
  balanceAfter: string;
  @ApiProperty({ example: 'Opening balance' }) reason: string;
  @ApiProperty({ type: UserRefDto }) createdBy: UserRefDto;
  @ApiProperty({ example: '2026-03-02T10:15:00.000Z' }) createdAt: string;
}
