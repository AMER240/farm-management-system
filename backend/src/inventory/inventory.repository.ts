import { Injectable } from '@nestjs/common';
import { InventoryItem, Prisma, StockMovementType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MovementWithRefs } from './inventory.mapper';

const movementRefs = {
  item: { select: { id: true, name: true, unit: true } },
  createdBy: { select: { id: true, fullName: true } },
} satisfies Prisma.StockMovementInclude;

@Injectable()
export class InventoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Low stock filter comparing two columns (currentQuantity <= minQuantity).
   * Archived items are never reported as low stock.
   */
  lowStockWhere(): Prisma.InventoryItemWhereInput {
    return {
      archivedAt: null,
      currentQuantity: { lte: this.prisma.inventoryItem.fields.minQuantity },
    };
  }

  findItems(
    where: Prisma.InventoryItemWhereInput,
    skip: number,
    take: number,
  ): Promise<[InventoryItem[], number]> {
    return this.prisma.$transaction([
      this.prisma.inventoryItem.findMany({ where, orderBy: { name: 'asc' }, skip, take }),
      this.prisma.inventoryItem.count({ where }),
    ]);
  }

  findItem(id: string, db: Prisma.TransactionClient = this.prisma): Promise<InventoryItem | null> {
    return db.inventoryItem.findUnique({ where: { id } });
  }

  createItem(data: Prisma.InventoryItemCreateInput): Promise<InventoryItem> {
    return this.prisma.inventoryItem.create({ data });
  }

  async lockItem(tx: Prisma.TransactionClient, id: string): Promise<InventoryItem | null> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "InventoryItem" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return rows.length ? this.findItem(id, tx) : null;
  }

  updateItem(
    tx: Prisma.TransactionClient,
    id: string,
    data: Prisma.InventoryItemUpdateInput,
  ): Promise<InventoryItem> {
    return tx.inventoryItem.update({ where: { id }, data });
  }

  async hasMovements(tx: Prisma.TransactionClient, itemId: string): Promise<boolean> {
    return (await tx.stockMovement.count({ where: { itemId } })) > 0;
  }

  /**
   * Atomically applies a movement to the item balance and returns the new
   * balance. OUT uses a conditional decrement: the row is updated only when
   * enough stock is available, so concurrent OUTs can never drive the balance
   * negative (PostgreSQL re-checks the WHERE clause after acquiring the row
   * lock). Returns null when the decrement was rejected.
   */
  async applyToBalance(
    tx: Prisma.TransactionClient,
    itemId: string,
    type: StockMovementType,
    quantity: Prisma.Decimal,
  ): Promise<Prisma.Decimal | null> {
    const rows =
      type === StockMovementType.IN
        ? await tx.$queryRaw<{ currentQuantity: Prisma.Decimal }[]>`
            UPDATE "InventoryItem"
               SET "currentQuantity" = "currentQuantity" + ${quantity}::numeric, "updatedAt" = NOW()
             WHERE "id" = ${itemId}::uuid
         RETURNING "currentQuantity"`
        : await tx.$queryRaw<{ currentQuantity: Prisma.Decimal }[]>`
            UPDATE "InventoryItem"
               SET "currentQuantity" = "currentQuantity" - ${quantity}::numeric, "updatedAt" = NOW()
             WHERE "id" = ${itemId}::uuid AND "currentQuantity" >= ${quantity}::numeric
         RETURNING "currentQuantity"`;
    return rows.length > 0 ? new Prisma.Decimal(rows[0].currentQuantity) : null;
  }

  createMovement(
    tx: Prisma.TransactionClient,
    data: Prisma.StockMovementUncheckedCreateInput,
  ): Promise<MovementWithRefs> {
    return tx.stockMovement.create({ data, include: movementRefs });
  }

  findMovements(
    where: Prisma.StockMovementWhereInput,
    skip: number,
    take: number,
  ): Promise<[MovementWithRefs[], number]> {
    return this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        include: movementRefs,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
  }
}
