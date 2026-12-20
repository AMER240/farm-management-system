import type { DecimalString, Timestamp, UserRef } from "./common";

export type InventoryCategory = "FEED" | "SEED" | "FERTILIZER" | "MEDICINE" | "OTHER";
export type InventoryUnit = "KG" | "LITER" | "PIECE";
export type StockMovementType = "IN" | "OUT";

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  minQuantity: DecimalString;
  currentQuantity: DecimalString;
  isLowStock: boolean;
  isArchived: boolean;
  archivedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StockMovement {
  id: string;
  item: { id: string; name: string; unit: InventoryUnit };
  type: StockMovementType;
  quantity: DecimalString;
  balanceAfter: DecimalString;
  reason: string;
  createdBy: UserRef;
  createdAt: Timestamp;
}

export interface CreateInventoryItemInput {
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  minQuantity?: DecimalString;
}

export interface UpdateInventoryItemInput {
  name?: string;
  category?: InventoryCategory;
  unit?: InventoryUnit;
  minQuantity?: DecimalString;
}

export interface CreateStockMovementInput {
  itemId: string;
  type: StockMovementType;
  quantity: DecimalString;
  reason: string;
}
