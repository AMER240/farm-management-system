import { ProductType } from '@prisma/client';
import {
  EggProductionStrategy,
  MilkProductionStrategy,
  ProductionStrategy,
} from './production-strategy';

/**
 * Looks up the strategy for a product. Callers depend only on the interface.
 * Registered in ProductionModule with a factory (the array is not injectable).
 */
export class ProductionStrategyRegistry {
  private readonly strategies: ReadonlyMap<ProductType, ProductionStrategy>;

  constructor(
    strategies: ProductionStrategy[] = [new MilkProductionStrategy(), new EggProductionStrategy()],
  ) {
    this.strategies = new Map(strategies.map((s) => [s.productType, s]));
  }

  forProduct(productType: ProductType): ProductionStrategy {
    const strategy = this.strategies.get(productType);
    if (!strategy) throw new Error(`No production strategy for ${productType}`);
    return strategy;
  }

  all(): ProductionStrategy[] {
    return [...this.strategies.values()];
  }
}
