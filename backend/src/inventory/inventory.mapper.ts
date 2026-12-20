import { InventoryItem, StockMovement, User } from '@prisma/client';
import { toArchiveState } from '../common/archive/archive';
import { decimalToString } from '../common/validation/decimal';
import { StockPolicy } from './domain/stock-policy';
import { InventoryItemResponseDto } from './dto/inventory-item.dto';
import { StockMovementResponseDto } from './dto/stock-movement.dto';

export type MovementWithRefs = StockMovement & {
  item: Pick<InventoryItem, 'id' | 'name' | 'unit'>;
  createdBy: Pick<User, 'id' | 'fullName'>;
};

export function toItemResponse(i: InventoryItem): InventoryItemResponseDto {
  return {
    id: i.id,
    name: i.name,
    category: i.category,
    unit: i.unit,
    minQuantity: decimalToString(i.minQuantity),
    currentQuantity: decimalToString(i.currentQuantity),
    isLowStock: i.archivedAt === null && StockPolicy.isLowStock(i.currentQuantity, i.minQuantity),
    ...toArchiveState(i.archivedAt),
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
  };
}

export function toMovementResponse(m: MovementWithRefs): StockMovementResponseDto {
  return {
    id: m.id,
    item: { id: m.item.id, name: m.item.name, unit: m.item.unit },
    type: m.type,
    quantity: decimalToString(m.quantity),
    balanceAfter: decimalToString(m.balanceAfter),
    reason: m.reason,
    createdBy: { id: m.createdBy.id, fullName: m.createdBy.fullName },
    createdAt: m.createdAt.toISOString(),
  };
}
