import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CropTypesController } from '../crops/crop-types.controller';
import { FieldsController } from '../crops/fields.controller';
import { PlantingsController } from '../crops/plantings.controller';
import { CreateStockMovementDto } from '../inventory/dto/stock-movement.dto';
import { InventoryController } from '../inventory/inventory.controller';
import { ReportsController } from '../reports/reports.controller';
import { TasksController } from '../tasks/tasks.controller';
import { ROLES_KEY } from './auth/roles.decorator';
import { RolesGuard } from './auth/roles.guard';
import { PaginationQueryDto } from './pagination/pagination-query.dto';
import { isDateOnly } from './validation/date-only';
import { isDecimalString } from './validation/decimal';

describe('validation helpers', () => {
  it('isDateOnly accepts real dates only', () => {
    expect(isDateOnly('2024-02-29')).toBe(true);
    expect(isDateOnly('2026-02-29')).toBe(false);
    expect(isDateOnly('2026-13-01')).toBe(false);
    expect(isDateOnly('2026-1-01')).toBe(false);
    expect(isDateOnly('2026-01-01T00:00:00Z')).toBe(false);
  });

  it('isDecimalString enforces sign and scale', () => {
    const rule = { scale: 3, maxIntegerDigits: 11, positive: true };
    expect(isDecimalString('12.345', rule)).toBe(true);
    expect(isDecimalString('12', rule)).toBe(true);
    expect(isDecimalString('0', rule)).toBe(false);
    expect(isDecimalString('0.000', rule)).toBe(false);
    expect(isDecimalString('-1', rule)).toBe(false);
    expect(isDecimalString('1.2345', rule)).toBe(false);
    expect(isDecimalString('1e3', rule)).toBe(false);
    expect(isDecimalString('abc', rule)).toBe(false);
    expect(isDecimalString('0', { ...rule, positive: false })).toBe(true);
  });

  it('movement DTO accepts numbers by normalising them to strings', () => {
    const dto = plainToInstance(CreateStockMovementDto, {
      itemId: '44444444-4444-4444-8444-444444444444',
      type: 'IN',
      quantity: 2.5,
      reason: 'Purchase',
    });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.quantity).toBe('2.5');
  });

  it('pagination defaults to 20 and caps at 100', () => {
    const defaults = plainToInstance(PaginationQueryDto, {});
    expect(defaults).toMatchObject({ page: 1, limit: 20 });
    expect(validateSync(plainToInstance(PaginationQueryDto, { limit: '101' }))).not.toHaveLength(0);
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const ctx = (handler: () => void, role?: Role) =>
    ({
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => ({ user: role ? { id: 'u', role } : undefined }) }),
    }) as unknown as ExecutionContext;

  it('allows a listed role and forbids others', () => {
    const handler = () => undefined;
    Reflect.defineMetadata(ROLES_KEY, [Role.ADMIN, Role.MANAGER], handler);
    expect(guard.canActivate(ctx(handler, Role.MANAGER))).toBe(true);
    expect(() => guard.canActivate(ctx(handler, Role.WORKER))).toThrow(ForbiddenException);
  });
});

/** Permission matrix: every route declares the roles from the issues. */
describe('route permissions', () => {
  const W = [Role.ADMIN, Role.MANAGER, Role.WORKER];
  const M = [Role.ADMIN, Role.MANAGER];
  const roles = (target: object, method?: string): Role[] | undefined => {
    const proto = (target as { prototype: Record<string, unknown> }).prototype;
    return method
      ? (Reflect.getMetadata(ROLES_KEY, proto[method] as object) ??
          Reflect.getMetadata(ROLES_KEY, target))
      : Reflect.getMetadata(ROLES_KEY, target);
  };

  it.each([
    [FieldsController, 'list', W],
    [FieldsController, 'get', W],
    [FieldsController, 'create', M],
    [FieldsController, 'update', M],
    [CropTypesController, 'list', W],
    [CropTypesController, 'create', M],
    [CropTypesController, 'update', M],
    [PlantingsController, 'list', W],
    [PlantingsController, 'get', W],
    [PlantingsController, 'create', M],
    [PlantingsController, 'update', M],
    [PlantingsController, 'listHarvests', W],
    [PlantingsController, 'createHarvest', M],
    [InventoryController, 'listItems', W],
    [InventoryController, 'getItem', W],
    [InventoryController, 'listMovements', W],
    [InventoryController, 'listAlerts', W],
    [InventoryController, 'createItem', M],
    [InventoryController, 'updateItem', M],
    [InventoryController, 'createMovement', M],
    [TasksController, 'list', W],
    [TasksController, 'get', W],
    [TasksController, 'updateStatus', W],
    [TasksController, 'listComments', W],
    [TasksController, 'addComment', W],
    [TasksController, 'create', M],
    [TasksController, 'update', M],
    [ReportsController, 'summary', M],
    [ReportsController, 'production', M],
    [ReportsController, 'harvest', M],
  ])('%p.%s', (controller, method, expected) => {
    expect(roles(controller, method)).toEqual(expected);
  });
});
