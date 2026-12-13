import { BadRequestException, ConflictException } from '@nestjs/common';
import { AnimalStatus, AnimalType, Prisma, ProductionUnit, ProductType } from '@prisma/client';
import { ProductionPolicy } from './production-policy';
import {
  BaseProductionStrategy,
  EggProductionStrategy,
  MilkProductionStrategy,
  ProductionStrategy,
} from './production-strategy';
import { ProductionStrategyRegistry } from './production-strategy.registry';

const D = (v: string | number) => new Prisma.Decimal(v);

describe('MilkProductionStrategy', () => {
  const milk = new MilkProductionStrategy();

  it('is measured in liters and produced by cows, sheep and goats only', () => {
    expect(milk.unit).toBe(ProductionUnit.LITER);
    for (const t of [AnimalType.COW, AnimalType.SHEEP, AnimalType.GOAT]) {
      expect(milk.supports(t)).toBe(true);
      expect(() => milk.validate(t, D('12.5'))).not.toThrow();
    }
    expect(milk.supports(AnimalType.CHICKEN)).toBe(false);
    expect(() => milk.validate(AnimalType.CHICKEN, D(1))).toThrow(BadRequestException);
  });

  it('accepts fractional liters, rejects zero and a wrong unit', () => {
    expect(() => milk.validate(AnimalType.COW, D('0.001'), ProductionUnit.LITER)).not.toThrow();
    expect(() => milk.validate(AnimalType.COW, D(0))).toThrow(BadRequestException);
    expect(() => milk.validate(AnimalType.COW, D(5), ProductionUnit.PIECE)).toThrow(
      /measured in LITER/,
    );
  });
});

describe('EggProductionStrategy', () => {
  const eggs = new EggProductionStrategy();

  it('is counted in whole pieces and produced by chickens only', () => {
    expect(eggs.unit).toBe(ProductionUnit.PIECE);
    expect(() => eggs.validate(AnimalType.CHICKEN, D(12), ProductionUnit.PIECE)).not.toThrow();
    expect(() => eggs.validate(AnimalType.CHICKEN, D('12.000'))).not.toThrow();
    expect(() => eggs.validate(AnimalType.CHICKEN, D('1.5'))).toThrow(/whole number/);
    expect(() => eggs.validate(AnimalType.COW, D(3))).toThrow(/COW animals do not produce EGGS/);
    expect(() => eggs.validate(AnimalType.CHICKEN, D(3), ProductionUnit.LITER)).toThrow(
      BadRequestException,
    );
  });
});

describe('aggregation', () => {
  it('sums quantities of one unit without float drift', () => {
    const total = new MilkProductionStrategy().aggregate([
      { unit: ProductionUnit.LITER, quantity: D('0.1') },
      { unit: ProductionUnit.LITER, quantity: D('0.2') },
    ]);
    expect(total).toEqual({
      productType: ProductType.MILK,
      unit: ProductionUnit.LITER,
      quantity: D('0.3'),
    });
    expect(total.quantity.toString()).toBe('0.3');
  });

  it('never adds different units together', () => {
    expect(() =>
      new EggProductionStrategy().aggregate([
        { unit: ProductionUnit.PIECE, quantity: D(10) },
        { unit: ProductionUnit.LITER, quantity: D(2) },
      ]),
    ).toThrow(BadRequestException);
  });

  it('returns a zero total for no records', () => {
    expect(new EggProductionStrategy().aggregate([]).quantity.toString()).toBe('0');
  });

  it('is used polymorphically through the interface', () => {
    const strategies: ProductionStrategy[] = [
      new MilkProductionStrategy(),
      new EggProductionStrategy(),
    ];
    expect(strategies.every((s) => s instanceof BaseProductionStrategy)).toBe(true);
    expect(strategies.map((s) => s.supports(AnimalType.CHICKEN))).toEqual([false, true]);
  });
});

describe('ProductionStrategyRegistry', () => {
  it('resolves one strategy per product', () => {
    const registry = new ProductionStrategyRegistry();
    expect(registry.forProduct(ProductType.MILK)).toBeInstanceOf(MilkProductionStrategy);
    expect(registry.forProduct(ProductType.EGGS)).toBeInstanceOf(EggProductionStrategy);
    expect(registry.all()).toHaveLength(Object.values(ProductType).length);
  });

  it('fails loudly for a product without a strategy', () => {
    const registry = new ProductionStrategyRegistry([new MilkProductionStrategy()]);
    expect(() => registry.forProduct(ProductType.EGGS)).toThrow(/No production strategy/);
  });
});

describe('ProductionPolicy', () => {
  it('rejects new production for sold or deceased animals', () => {
    const animal = (status: AnimalStatus) => ({
      type: AnimalType.COW,
      status,
      canReceiveRecords: () => status !== AnimalStatus.SOLD && status !== AnimalStatus.DECEASED,
      assertValidRecordDate: () => undefined,
    });
    expect(() => ProductionPolicy.assertCanProduce(animal(AnimalStatus.ACTIVE))).not.toThrow();
    expect(() => ProductionPolicy.assertCanProduce(animal(AnimalStatus.SICK))).not.toThrow();
    expect(() => ProductionPolicy.assertCanProduce(animal(AnimalStatus.SOLD))).toThrow(
      ConflictException,
    );
    expect(() => ProductionPolicy.assertCanProduce(animal(AnimalStatus.DECEASED))).toThrow(
      ConflictException,
    );
  });
});
