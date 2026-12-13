import { BadRequestException } from '@nestjs/common';
import { AnimalType, Prisma, ProductionUnit, ProductType } from '@prisma/client';

/** A quantity measured in a unit. The building block for production totals. */
export interface ProductionQuantity {
  unit: ProductionUnit;
  quantity: Prisma.Decimal;
}

/** A total for one product in one unit. Totals never mix products or units. */
export interface ProductionTotal extends ProductionQuantity {
  productType: ProductType;
}

/**
 * Strategy for one kind of animal product (BE-04). Each product knows which
 * species produce it, the only unit it is measured in, which quantities are
 * valid and how its quantities are added up. New products are added with a new
 * strategy class, without changing the service (Open/Closed).
 */
export interface ProductionStrategy {
  readonly productType: ProductType;
  readonly unit: ProductionUnit;
  /** True when animals of this species produce this product. */
  supports(animalType: AnimalType): boolean;
  /**
   * Validates one record against the product rules. `unit` is optional:
   * when given it must be this product's unit.
   */
  validate(animalType: AnimalType, quantity: Prisma.Decimal, unit?: ProductionUnit): void;
  /** Sums quantities of this product. Rejects any quantity in another unit. */
  aggregate(quantities: ProductionQuantity[]): ProductionTotal;
}

/**
 * Shared template for product strategies (Template Method): validation always
 * checks unit, species and quantity in the same order; subclasses describe the
 * product and may tighten the quantity rule.
 */
export abstract class BaseProductionStrategy implements ProductionStrategy {
  abstract readonly productType: ProductType;
  abstract readonly unit: ProductionUnit;
  protected abstract readonly producers: readonly AnimalType[];

  supports(animalType: AnimalType): boolean {
    return this.producers.includes(animalType);
  }

  validate(animalType: AnimalType, quantity: Prisma.Decimal, unit?: ProductionUnit): void {
    this.assertUnit(unit);
    if (!this.supports(animalType)) {
      throw new BadRequestException(
        `${animalType} animals do not produce ${this.productType}; ` +
          `${this.productType} comes from ${this.producers.join(', ')}`,
      );
    }
    if (!quantity.gt(0)) throw new BadRequestException('quantity must be greater than 0');
    this.validateQuantity(quantity);
  }

  aggregate(quantities: ProductionQuantity[]): ProductionTotal {
    const quantity = quantities.reduce((total, q) => {
      this.assertUnit(q.unit);
      return total.plus(q.quantity);
    }, new Prisma.Decimal(0));
    return { productType: this.productType, unit: this.unit, quantity };
  }

  /** Hook for product specific quantity rules. */
  protected validateQuantity(_quantity: Prisma.Decimal): void {}

  private assertUnit(unit?: ProductionUnit): void {
    if (unit !== undefined && unit !== this.unit) {
      throw new BadRequestException(`${this.productType} is measured in ${this.unit}, not ${unit}`);
    }
  }
}

/** Milk from cows, sheep and goats, in liters (fractions allowed). */
export class MilkProductionStrategy extends BaseProductionStrategy {
  readonly productType = ProductType.MILK;
  readonly unit = ProductionUnit.LITER;
  protected readonly producers = [AnimalType.COW, AnimalType.SHEEP, AnimalType.GOAT] as const;
}

/** Eggs from chickens, counted in whole pieces. */
export class EggProductionStrategy extends BaseProductionStrategy {
  readonly productType = ProductType.EGGS;
  readonly unit = ProductionUnit.PIECE;
  protected readonly producers = [AnimalType.CHICKEN] as const;

  protected override validateQuantity(quantity: Prisma.Decimal): void {
    if (!quantity.isInteger()) {
      throw new BadRequestException('quantity must be a whole number of eggs');
    }
  }
}
