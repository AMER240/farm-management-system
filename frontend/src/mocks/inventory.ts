import { addDecimalStrings, subtractDecimalStrings } from "@/lib/format";
import {
  INVENTORY_SCALE,
  isLowStock,
  validateMinQuantity,
  validateMovementQuantity,
} from "@/lib/inventory-rules";
import { isManager } from "@/lib/navigation";
import type {
  CreateInventoryItemInput,
  CreateStockMovementInput,
  InventoryCategory,
  InventoryItem,
  InventoryUnit,
  StockMovement,
  StockMovementType,
  UpdateInventoryItemInput,
} from "@/types/inventory";
import type { User } from "@/types/users";
import * as fixtures from "./fixtures";
import { MockError } from "./mock-error";

export interface InventoryMockRequest {
  params: string[];
  query: URLSearchParams;
  body: unknown;
  user: User | null;
}

const VALID_CATEGORIES = new Set<InventoryCategory>([
  "FEED",
  "SEED",
  "FERTILIZER",
  "MEDICINE",
  "OTHER",
]);
const VALID_UNITS = new Set<InventoryUnit>(["KG", "LITER", "PIECE"]);
const VALID_MOVEMENT_TYPES = new Set<StockMovementType>(["IN", "OUT"]);

const clone = <T>(items: T[]): T[] => items.map((item) => structuredClone(item));

let mockItems: InventoryItem[] = clone(fixtures.inventoryItems);
let mockMovements: StockMovement[] = clone(fixtures.stockMovements);

/** Restores in-memory inventory fixtures to their initial state (used by tests). */
export function resetInventoryMocks(): void {
  mockItems = clone(fixtures.inventoryItems);
  mockMovements = clone(fixtures.stockMovements);
}

export const getMockInventoryItems = (): InventoryItem[] => mockItems;
export const getMockStockMovements = (): StockMovement[] => mockMovements;

const equalsName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("tr") === b.trim().toLocaleLowerCase("tr");

function assertCanWrite(user: User | null): void {
  if (user && !isManager(user.role)) {
    throw new MockError(403, "Forbidden resource");
  }
}

export function createInventoryItem({ body, user }: InventoryMockRequest): InventoryItem {
  assertCanWrite(user);
  const raw = (body ?? {}) as Record<string, unknown>;
  if ("currentQuantity" in raw) {
    throw new MockError(400, "property currentQuantity should not exist");
  }
  const input = raw as Partial<CreateInventoryItemInput>;

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 100) {
    throw new MockError(400, "name must be between 1 and 100 characters");
  }
  if (!input.category || !VALID_CATEGORIES.has(input.category)) {
    throw new MockError(400, "category must be a valid InventoryCategory");
  }
  if (!input.unit || !VALID_UNITS.has(input.unit)) {
    throw new MockError(400, "unit must be a valid InventoryUnit");
  }

  const minCheck = validateMinQuantity(
    input.minQuantity === undefined ? "" : String(input.minQuantity),
    input.unit,
  );
  if (minCheck.error || minCheck.value === undefined) {
    throw new MockError(
      400,
      input.unit === "PIECE"
        ? "minQuantity must be a whole number for items measured in PIECE"
        : "minQuantity must be a non-negative decimal string",
    );
  }

  if (mockItems.some((item) => equalsName(item.name, name))) {
    throw new MockError(409, `An inventory item named "${name}" already exists`);
  }

  const now = new Date().toISOString();
  const created: InventoryItem = {
    id: crypto.randomUUID(),
    name,
    category: input.category,
    unit: input.unit,
    minQuantity: minCheck.value,
    currentQuantity: "0",
    isLowStock: isLowStock("0", minCheck.value),
    isArchived: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  mockItems.unshift(created);
  return created;
}

export function updateInventoryItem({
  params: [id],
  body,
  user,
}: InventoryMockRequest): InventoryItem {
  assertCanWrite(user);
  const raw = (body ?? {}) as Record<string, unknown>;
  if ("currentQuantity" in raw) {
    throw new MockError(400, "property currentQuantity should not exist");
  }

  const index = mockItems.findIndex((item) => item.id === id);
  if (index === -1) throw new MockError(404, "Inventory item not found");
  const current = mockItems[index];
  const input = raw as Partial<UpdateInventoryItemInput>;

  let name = current.name;
  if (input.name !== undefined) {
    name = input.name.trim();
    if (!name || name.length > 100) {
      throw new MockError(400, "name must be between 1 and 100 characters");
    }
    if (mockItems.some((item) => item.id !== id && equalsName(item.name, name))) {
      throw new MockError(409, `An inventory item named "${name}" already exists`);
    }
  }

  let category = current.category;
  if (input.category !== undefined) {
    if (!VALID_CATEGORIES.has(input.category)) {
      throw new MockError(400, "category must be a valid InventoryCategory");
    }
    category = input.category;
  }

  let unit = current.unit;
  if (input.unit !== undefined) {
    if (!VALID_UNITS.has(input.unit)) {
      throw new MockError(400, "unit must be a valid InventoryUnit");
    }
    if (input.unit !== current.unit) {
      const hasMovements = mockMovements.some((m) => m.item.id === id);
      if (hasMovements) {
        throw new MockError(409, "Unit cannot be changed after stock movements have been recorded");
      }
      unit = input.unit;
    }
  }

  const minQuantityRaw =
    input.minQuantity !== undefined ? String(input.minQuantity) : current.minQuantity;
  const minCheck = validateMinQuantity(minQuantityRaw, unit);
  if (minCheck.error || minCheck.value === undefined) {
    throw new MockError(
      400,
      unit === "PIECE"
        ? "minQuantity must be a whole number for items measured in PIECE"
        : "minQuantity must be a non-negative decimal string",
    );
  }

  const updated: InventoryItem = {
    ...current,
    name,
    category,
    unit,
    minQuantity: minCheck.value,
    isLowStock: !current.isArchived && isLowStock(current.currentQuantity, minCheck.value),
    updatedAt: new Date().toISOString(),
  };
  mockItems[index] = updated;

  if (name !== current.name || unit !== current.unit) {
    for (const movement of mockMovements) {
      if (movement.item.id === id) {
        movement.item = { id, name, unit };
      }
    }
  }
  return updated;
}

export function archiveInventoryItem({ params: [id], user }: InventoryMockRequest): InventoryItem {
  assertCanWrite(user);
  const index = mockItems.findIndex((item) => item.id === id);
  if (index === -1) throw new MockError(404, "Inventory item not found");
  const current = mockItems[index];
  if (current.isArchived) return current;
  const now = new Date().toISOString();
  const updated: InventoryItem = {
    ...current,
    isLowStock: false,
    isArchived: true,
    archivedAt: now,
    updatedAt: now,
  };
  mockItems[index] = updated;
  return updated;
}

export function restoreInventoryItem({ params: [id], user }: InventoryMockRequest): InventoryItem {
  assertCanWrite(user);
  const index = mockItems.findIndex((item) => item.id === id);
  if (index === -1) throw new MockError(404, "Inventory item not found");
  const current = mockItems[index];
  if (!current.isArchived) return current;
  const updated: InventoryItem = {
    ...current,
    isLowStock: isLowStock(current.currentQuantity, current.minQuantity),
    isArchived: false,
    archivedAt: null,
    updatedAt: new Date().toISOString(),
  };
  mockItems[index] = updated;
  return updated;
}

export function createStockMovement({ body, user }: InventoryMockRequest): StockMovement {
  assertCanWrite(user);
  const input = (body ?? {}) as Partial<CreateStockMovementInput>;

  const itemIndex = mockItems.findIndex((item) => item.id === input.itemId);
  if (itemIndex === -1) throw new MockError(404, "Inventory item not found");
  const item = mockItems[itemIndex];
  if (item.isArchived) {
    throw new MockError(409, "Inventory item is archived and cannot be used for new records");
  }

  if (!input.type || !VALID_MOVEMENT_TYPES.has(input.type)) {
    throw new MockError(400, "type must be IN or OUT");
  }

  const qtyCheck = validateMovementQuantity(String(input.quantity ?? ""), item.unit);
  if (qtyCheck.error || !qtyCheck.value) {
    throw new MockError(
      400,
      item.unit === "PIECE"
        ? "quantity must be a whole number for items measured in PIECE"
        : "quantity must be a positive decimal string",
    );
  }

  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!reason || reason.length > 500) {
    throw new MockError(400, "reason must be between 1 and 500 characters");
  }

  let balanceAfter: string;
  if (input.type === "IN") {
    balanceAfter = addDecimalStrings(item.currentQuantity, qtyCheck.value, INVENTORY_SCALE);
  } else {
    const subtracted = subtractDecimalStrings(
      item.currentQuantity,
      qtyCheck.value,
      INVENTORY_SCALE,
    );
    if (subtracted === null) {
      throw new MockError(
        409,
        `Insufficient stock: requested ${qtyCheck.value}, available ${item.currentQuantity}`,
      );
    }
    balanceAfter = subtracted;
  }

  const now = new Date().toISOString();
  const actor = user ?? fixtures.users[1];
  const movement: StockMovement = {
    id: crypto.randomUUID(),
    item: { id: item.id, name: item.name, unit: item.unit },
    type: input.type,
    quantity: qtyCheck.value,
    balanceAfter,
    reason,
    createdBy: { id: actor.id, fullName: actor.name },
    createdAt: now,
  };

  mockItems[itemIndex] = {
    ...item,
    currentQuantity: balanceAfter,
    isLowStock: isLowStock(balanceAfter, item.minQuantity),
    updatedAt: now,
  };
  mockMovements.unshift(movement);
  return movement;
}
