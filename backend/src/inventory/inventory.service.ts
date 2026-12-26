import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ArchivePolicy, archivedWhere } from '../common/archive/archive';
import { AuthUser } from '../common/auth/auth-user';
import { ConflictOnUnique } from '../common/errors/conflict-on-unique.decorator';
import {
  paginated,
  Paginated,
  PaginationQueryDto,
  toSkipTake,
} from '../common/pagination/pagination-query.dto';
import { addDays, parseDateOnly } from '../common/validation/date-only';
import { PrismaService } from '../prisma/prisma.service';
import { StockChangeSubject } from './domain/stock-observer';
import { StockPolicy } from './domain/stock-policy';
import {
  CreateInventoryItemDto,
  InventoryItemResponseDto,
  ListInventoryItemsQueryDto,
  UpdateInventoryItemDto,
} from './dto/inventory-item.dto';
import {
  CreateStockMovementDto,
  ListStockMovementsQueryDto,
  StockMovementResponseDto,
} from './dto/stock-movement.dto';
import { toItemResponse, toMovementResponse } from './inventory.mapper';
import { InventoryRepository } from './inventory.repository';

@Injectable()
export class InventoryService {
  /** Clock is overridable in tests. */
  now: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly repo: InventoryRepository,
    private readonly stockChanges: StockChangeSubject,
  ) {}

  async listItems(query: ListInventoryItemsQueryDto): Promise<Paginated<InventoryItemResponseDto>> {
    const lowStock = this.repo.lowStockWhere();
    const where: Prisma.InventoryItemWhereInput = {
      ...archivedWhere(query.archived),
      category: query.category,
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
      ...(query.lowStock === true ? { AND: lowStock } : {}),
      ...(query.lowStock === false ? { NOT: lowStock } : {}),
    };
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.repo.findItems(where, skip, take);
    return paginated(rows.map(toItemResponse), total, query);
  }

  async listAlerts(query: PaginationQueryDto): Promise<Paginated<InventoryItemResponseDto>> {
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.repo.findItems(this.repo.lowStockWhere(), skip, take);
    return paginated(rows.map(toItemResponse), total, query);
  }

  async getItem(id: string): Promise<InventoryItemResponseDto> {
    const item = await this.repo.findItem(id);
    if (!item) throw new NotFoundException('Inventory item not found');
    return toItemResponse(item);
  }

  @ConflictOnUnique(
    (dto: CreateInventoryItemDto) => `An inventory item named "${dto.name}" already exists`,
  )
  async createItem(dto: CreateInventoryItemDto): Promise<InventoryItemResponseDto> {
    const minQuantity = new Prisma.Decimal(dto.minQuantity ?? '0');
    StockPolicy.assertQuantityFitsUnit(dto.unit, minQuantity, 'minQuantity');
    const item = await this.repo.createItem({
      name: dto.name,
      category: dto.category,
      unit: dto.unit,
      minQuantity,
    });
    return toItemResponse(item);
  }

  @ConflictOnUnique(
    (_id: string, dto: UpdateInventoryItemDto) =>
      `An inventory item named "${dto.name}" already exists`,
  )
  async updateItem(id: string, dto: UpdateInventoryItemDto): Promise<InventoryItemResponseDto> {
    const item = await this.prisma.$transaction(async (tx) => {
      const current = await this.repo.lockItem(tx, id);
      if (!current) throw new NotFoundException('Inventory item not found');

      const unitChanges = dto.unit !== undefined && dto.unit !== current.unit;
      StockPolicy.assertUnitChangeAllowed(
        current.unit,
        dto.unit,
        unitChanges && (await this.repo.hasMovements(tx, id)),
      );
      const unit = dto.unit ?? current.unit;
      const minQuantity =
        dto.minQuantity !== undefined ? new Prisma.Decimal(dto.minQuantity) : current.minQuantity;
      StockPolicy.assertQuantityFitsUnit(unit, minQuantity, 'minQuantity');

      return this.repo.updateItem(tx, id, {
        name: dto.name,
        category: dto.category,
        unit: dto.unit,
        minQuantity: dto.minQuantity !== undefined ? minQuantity : undefined,
      });
    });
    return toItemResponse(item);
  }

  /**
   * Soft delete (FR-08): the item and its movement history are kept, the item
   * disappears from default lists and alerts and accepts no new movements.
   * Idempotent; the first archive timestamp is kept.
   */
  archiveItem(id: string): Promise<InventoryItemResponseDto> {
    return this.setArchived(id, true);
  }

  /** Makes an archived item available again. Idempotent. */
  restoreItem(id: string): Promise<InventoryItemResponseDto> {
    return this.setArchived(id, false);
  }

  private async setArchived(id: string, archive: boolean): Promise<InventoryItemResponseDto> {
    const item = await this.prisma.$transaction(async (tx) => {
      const current = await this.repo.lockItem(tx, id);
      if (!current) throw new NotFoundException('Inventory item not found');
      if ((current.archivedAt !== null) === archive) return current;
      return this.repo.updateItem(tx, id, { archivedAt: archive ? this.now() : null });
    });
    return toItemResponse(item);
  }

  /**
   * Records an immutable movement and updates the balance in one transaction:
   * if either write fails, both are rolled back. Observers are told after the
   * commit, so they never see a movement that was rolled back.
   */
  async createMovement(
    dto: CreateStockMovementDto,
    user: AuthUser,
  ): Promise<StockMovementResponseDto> {
    const quantity = new Prisma.Decimal(dto.quantity);
    const { item, movement } = await this.prisma.$transaction(async (tx) => {
      const item = await this.repo.lockItem(tx, dto.itemId);
      if (!item) throw new NotFoundException('Inventory item not found');
      // The row lock serialises this check with archive/restore of the item.
      ArchivePolicy.assertActive(item.archivedAt, 'Inventory item');
      StockPolicy.assertQuantityFitsUnit(item.unit, quantity);

      const balanceAfter = await this.repo.applyToBalance(tx, item.id, dto.type, quantity);
      if (balanceAfter === null) {
        throw StockPolicy.insufficientStock(item.currentQuantity, quantity);
      }
      const movement = await this.repo.createMovement(tx, {
        itemId: item.id,
        type: dto.type,
        quantity,
        balanceAfter,
        reason: dto.reason,
        createdById: user.id,
      });
      return { item, movement };
    });
    await this.stockChanges.notify({
      itemId: item.id,
      itemName: item.name,
      unit: item.unit,
      minQuantity: item.minQuantity,
      previousQuantity: item.currentQuantity,
      currentQuantity: movement.balanceAfter,
    });
    return toMovementResponse(movement);
  }

  async listMovements(
    query: ListStockMovementsQueryDto,
  ): Promise<Paginated<StockMovementResponseDto>> {
    const where: Prisma.StockMovementWhereInput = {
      itemId: query.itemId,
      type: query.type,
      createdAt:
        query.from || query.to
          ? {
              gte: query.from ? parseDateOnly(query.from) : undefined,
              lt: query.to ? addDays(parseDateOnly(query.to), 1) : undefined,
            }
          : undefined,
    };
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.repo.findMovements(where, skip, take);
    return paginated(rows.map(toMovementResponse), total, query);
  }
}
