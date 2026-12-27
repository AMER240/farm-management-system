import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  InventoryCategory,
  InventoryItem,
  InventoryUnit,
  Prisma,
  Role,
  StockMovementType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StockChangeSubject } from './domain/stock-observer';
import { StockPolicy } from './domain/stock-policy';
import { InventoryRepository } from './inventory.repository';
import { InventoryService } from './inventory.service';

const ITEM = '44444444-4444-4444-8444-444444444444';
const user = { id: '55555555-5555-4555-8555-555555555555', role: Role.MANAGER };
const D = (v: string | number) => new Prisma.Decimal(v);

function item(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: ITEM,
    name: 'Feed',
    category: InventoryCategory.FEED,
    unit: InventoryUnit.KG,
    minQuantity: D(10),
    currentQuantity: D(50),
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('StockPolicy', () => {
  it('requires whole numbers for PIECE', () => {
    expect(() => StockPolicy.assertQuantityFitsUnit(InventoryUnit.PIECE, D('1.5'))).toThrow(
      BadRequestException,
    );
    expect(() => StockPolicy.assertQuantityFitsUnit(InventoryUnit.PIECE, D('3'))).not.toThrow();
    expect(() => StockPolicy.assertQuantityFitsUnit(InventoryUnit.KG, D('1.5'))).not.toThrow();
  });

  it('treats current <= min as low stock', () => {
    expect(StockPolicy.isLowStock(D(10), D(10))).toBe(true);
    expect(StockPolicy.isLowStock(D('10.001'), D(10))).toBe(false);
    expect(StockPolicy.isLowStock(D(0), D(0))).toBe(true);
  });

  it('locks the unit once movements exist', () => {
    expect(() =>
      StockPolicy.assertUnitChangeAllowed(InventoryUnit.KG, InventoryUnit.LITER, true),
    ).toThrow(ConflictException);
    expect(() =>
      StockPolicy.assertUnitChangeAllowed(InventoryUnit.KG, InventoryUnit.LITER, false),
    ).not.toThrow();
    expect(() =>
      StockPolicy.assertUnitChangeAllowed(InventoryUnit.KG, InventoryUnit.KG, true),
    ).not.toThrow();
  });
});

describe('InventoryService', () => {
  let service: InventoryService;
  let repo: jest.Mocked<InventoryRepository>;
  let stockChanges: jest.Mocked<StockChangeSubject>;
  const tx = {} as Prisma.TransactionClient;

  beforeEach(() => {
    const prisma = {
      $transaction: jest.fn((fn: (t: Prisma.TransactionClient) => unknown) => fn(tx)),
    } as unknown as PrismaService;
    repo = {
      lockItem: jest.fn().mockResolvedValue(item()),
      applyToBalance: jest.fn(),
      createMovement: jest.fn((_tx, data) =>
        Promise.resolve({
          id: 'm1',
          createdAt: new Date(),
          item: { id: ITEM, name: 'Feed', unit: InventoryUnit.KG },
          createdBy: { id: user.id, fullName: 'Manager' },
          ...data,
        }),
      ),
      hasMovements: jest.fn().mockResolvedValue(true),
      updateItem: jest.fn().mockResolvedValue(item()),
      createItem: jest.fn((data) => Promise.resolve(item(data))),
    } as unknown as jest.Mocked<InventoryRepository>;
    stockChanges = { notify: jest.fn() } as unknown as jest.Mocked<StockChangeSubject>;
    service = new InventoryService(prisma, repo, stockChanges);
  });

  it('records an IN movement with the resulting balance', async () => {
    repo.applyToBalance.mockResolvedValue(D('75.5'));
    const res = await service.createMovement(
      { itemId: ITEM, type: StockMovementType.IN, quantity: '25.5', reason: 'Purchase' },
      user,
    );
    expect(res.balanceAfter).toBe('75.5');
    expect(res.createdBy.id).toBe(user.id);
    expect(stockChanges.notify).toHaveBeenCalledWith(
      expect.objectContaining({ previousQuantity: D(50), currentQuantity: D('75.5') }),
    );
  });

  it('returns 409 on insufficient stock and does not write a movement', async () => {
    repo.applyToBalance.mockResolvedValue(null);
    await expect(
      service.createMovement(
        { itemId: ITEM, type: StockMovementType.OUT, quantity: '51', reason: 'Feeding' },
        user,
      ),
    ).rejects.toThrow(new ConflictException('Insufficient stock: requested 51, available 50'));
    expect(repo.createMovement).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown item', async () => {
    repo.lockItem.mockResolvedValue(null);
    await expect(
      service.createMovement(
        { itemId: ITEM, type: StockMovementType.IN, quantity: '1', reason: 'x' },
        user,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects fractional quantities for PIECE items before touching the balance', async () => {
    repo.lockItem.mockResolvedValue(item({ unit: InventoryUnit.PIECE }));
    await expect(
      service.createMovement(
        { itemId: ITEM, type: StockMovementType.IN, quantity: '1.5', reason: 'x' },
        user,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.applyToBalance).not.toHaveBeenCalled();
  });

  it('propagates a failing movement insert so the transaction rolls back', async () => {
    repo.applyToBalance.mockResolvedValue(D(40));
    repo.createMovement.mockRejectedValue(new Error('insert failed'));
    await expect(
      service.createMovement(
        { itemId: ITEM, type: StockMovementType.OUT, quantity: '10', reason: 'x' },
        user,
      ),
    ).rejects.toThrow('insert failed');
    expect(stockChanges.notify).not.toHaveBeenCalled();
  });

  it('refuses to change the unit after movements', async () => {
    await expect(service.updateItem(ITEM, { unit: InventoryUnit.LITER })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rejects a fractional minQuantity for PIECE items', async () => {
    await expect(
      service.createItem({
        name: 'Syringes',
        category: InventoryCategory.MEDICINE,
        unit: InventoryUnit.PIECE,
        minQuantity: '2.5',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates items with a zero opening balance', async () => {
    const res = await service.createItem({
      name: 'Seed',
      category: InventoryCategory.SEED,
      unit: InventoryUnit.KG,
    });
    expect(repo.createItem).toHaveBeenCalledWith(
      expect.not.objectContaining({ currentQuantity: expect.anything() }),
    );
    expect(res.minQuantity).toBe('0');
  });

  describe('archive', () => {
    const NOW = new Date('2026-12-14T08:00:00Z');
    beforeEach(() => {
      service.now = () => NOW;
      repo.updateItem.mockImplementation((_tx, _id, data) =>
        Promise.resolve(item({ archivedAt: data.archivedAt as Date | null })),
      );
    });

    it('archives an item under the row lock and keeps it (no delete)', async () => {
      const res = await service.archiveItem(ITEM);
      expect(repo.lockItem).toHaveBeenCalledWith(tx, ITEM);
      expect(repo.updateItem).toHaveBeenCalledWith(tx, ITEM, { archivedAt: NOW });
      expect(res).toMatchObject({ isArchived: true, archivedAt: NOW.toISOString() });
    });

    it('is idempotent: archiving twice keeps the first timestamp', async () => {
      const first = new Date('2026-12-01T00:00:00Z');
      repo.lockItem.mockResolvedValue(item({ archivedAt: first }));
      const res = await service.archiveItem(ITEM);
      expect(repo.updateItem).not.toHaveBeenCalled();
      expect(res.archivedAt).toBe(first.toISOString());
    });

    it('restores an archived item', async () => {
      repo.lockItem.mockResolvedValue(item({ archivedAt: NOW }));
      const res = await service.restoreItem(ITEM);
      expect(repo.updateItem).toHaveBeenCalledWith(tx, ITEM, { archivedAt: null });
      expect(res.isArchived).toBe(false);
    });

    it('returns 404 for an unknown item', async () => {
      repo.lockItem.mockResolvedValue(null);
      await expect(service.archiveItem(ITEM)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects new movements for an archived item with 409 before touching the balance', async () => {
      repo.lockItem.mockResolvedValue(item({ archivedAt: NOW }));
      await expect(
        service.createMovement(
          { itemId: ITEM, type: StockMovementType.IN, quantity: '1', reason: 'x' },
          user,
        ),
      ).rejects.toThrow('Inventory item is archived');
      expect(repo.applyToBalance).not.toHaveBeenCalled();
      expect(repo.createMovement).not.toHaveBeenCalled();
    });

    it('never flags an archived item as low stock', async () => {
      repo.lockItem.mockResolvedValue(item({ currentQuantity: D(0), archivedAt: NOW }));
      expect((await service.archiveItem(ITEM)).isLowStock).toBe(false);
    });
  });
});
