import { Logger } from '@nestjs/common';
import { StockChange, StockObserver } from './stock-observer';
import { StockPolicy } from './stock-policy';

/**
 * Concrete observer: reports the moment an item becomes low and the moment it
 * recovers. Movements that stay on one side of the minimum are not reported.
 */
export class LowStockObserver implements StockObserver {
  constructor(private readonly logger: Pick<Logger, 'log' | 'warn'> = new Logger('LowStock')) {}

  onStockChanged(change: StockChange): void {
    const { itemName, unit, minQuantity, previousQuantity, currentQuantity } = change;
    const wasLow = StockPolicy.isLowStock(previousQuantity, minQuantity);
    const isLow = StockPolicy.isLowStock(currentQuantity, minQuantity);
    if (wasLow === isLow) return;

    const balance = `${currentQuantity.toString()} ${unit} (minimum ${minQuantity.toString()})`;
    if (isLow) this.logger.warn(`"${itemName}" is low: ${balance}`);
    else this.logger.log(`"${itemName}" is back above its minimum: ${balance}`);
  }
}
