import { BadRequestException, ConflictException } from '@nestjs/common';
import { InventoryUnit, Prisma } from '@prisma/client';

/** Pure stock rules for BE-06. */
export class StockPolicy {
  /** PIECE items are counted in whole units. */
  static assertQuantityFitsUnit(
    unit: InventoryUnit,
    quantity: Prisma.Decimal,
    field = 'quantity',
  ): void {
    if (unit === InventoryUnit.PIECE && !quantity.isInteger()) {
      throw new BadRequestException(`${field} must be a whole number for items measured in PIECE`);
    }
  }

  /** The unit is fixed once the item has stock history. */
  static assertUnitChangeAllowed(
    current: InventoryUnit,
    next: InventoryUnit | undefined,
    hasMovements: boolean,
  ): void {
    if (next !== undefined && next !== current && hasMovements) {
      throw new ConflictException(
        'Unit cannot be changed after stock movements have been recorded',
      );
    }
  }

  /** Low stock: current quantity at or below the configured minimum. */
  static isLowStock(current: Prisma.Decimal, min: Prisma.Decimal): boolean {
    return current.lte(min);
  }

  static insufficientStock(
    available: Prisma.Decimal,
    requested: Prisma.Decimal,
  ): ConflictException {
    return new ConflictException(
      `Insufficient stock: requested ${requested.toString()}, available ${available.toString()}`,
    );
  }
}
