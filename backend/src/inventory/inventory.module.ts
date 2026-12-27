import { Module } from '@nestjs/common';
import { LowStockObserver } from './domain/low-stock.observer';
import { StockChangeSubject } from './domain/stock-observer';
import { InventoryController } from './inventory.controller';
import { InventoryRepository } from './inventory.repository';
import { InventoryService } from './inventory.service';

/** BE-06: inventory items, immutable stock ledger and low-stock alerts. */
@Module({
  controllers: [InventoryController],
  providers: [
    InventoryRepository,
    InventoryService,
    {
      // Every observer of stock changes is subscribed here.
      provide: StockChangeSubject,
      useFactory: () => {
        const subject = new StockChangeSubject();
        subject.subscribe(new LowStockObserver());
        return subject;
      },
    },
  ],
  exports: [InventoryRepository],
})
export class InventoryModule {}
