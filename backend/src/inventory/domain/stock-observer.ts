import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** What happened to the balance of one item. */
export interface StockChange {
  itemId: string;
  itemName: string;
  unit: string;
  minQuantity: Prisma.Decimal;
  previousQuantity: Prisma.Decimal;
  currentQuantity: Prisma.Decimal;
}

export interface StockObserver {
  onStockChanged(change: StockChange): void | Promise<void>;
}

/**
 * Subject of the GoF Observer pattern. InventoryService publishes a change here
 * and does not know who reacts to it. Observers are independent: when one
 * fails, the error is logged and the others still run.
 */
export class StockChangeSubject {
  private readonly observers = new Set<StockObserver>();

  constructor(private readonly logger: Pick<Logger, 'error'> = new Logger('StockChangeSubject')) {}

  subscribe(observer: StockObserver): void {
    this.observers.add(observer);
  }

  unsubscribe(observer: StockObserver): void {
    this.observers.delete(observer);
  }

  async notify(change: StockChange): Promise<void> {
    for (const observer of this.observers) {
      try {
        await observer.onStockChanged(change);
      } catch (e) {
        this.logger.error(`Stock observer failed for item ${change.itemId}: ${String(e)}`);
      }
    }
  }
}
