import { Prisma } from '@prisma/client';
import { LowStockObserver } from './low-stock.observer';
import { StockChange, StockChangeSubject } from './stock-observer';

const D = (v: string | number) => new Prisma.Decimal(v);
const change = (previous: number, current: number): StockChange => ({
  itemId: 'item-1',
  itemName: 'Feed',
  unit: 'KG',
  minQuantity: D(10),
  previousQuantity: D(previous),
  currentQuantity: D(current),
});

describe('StockChangeSubject (Observer)', () => {
  it('notifies every subscribed observer, and none after unsubscribe', async () => {
    const subject = new StockChangeSubject();
    const first = { onStockChanged: jest.fn() };
    const second = { onStockChanged: jest.fn() };
    subject.subscribe(first);
    subject.subscribe(second);
    await subject.notify(change(20, 15));
    subject.unsubscribe(first);
    await subject.notify(change(15, 12));
    expect(first.onStockChanged).toHaveBeenCalledTimes(1);
    expect(second.onStockChanged).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      'throws',
      jest.fn(() => {
        throw new Error('mail down');
      }),
    ],
    ['rejects', jest.fn().mockRejectedValue(new Error('mail down'))],
  ])('keeps going when an observer %s', async (_how, onStockChanged) => {
    const logger = { error: jest.fn() };
    const subject = new StockChangeSubject(logger);
    const healthy = { onStockChanged: jest.fn() };
    subject.subscribe({ onStockChanged });
    subject.subscribe(healthy);
    await expect(subject.notify(change(20, 5))).resolves.toBeUndefined();
    expect(healthy.onStockChanged).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('mail down'));
  });
});

describe('LowStockObserver', () => {
  const run = (previous: number, current: number) => {
    const logger = { log: jest.fn(), warn: jest.fn() };
    new LowStockObserver(logger).onStockChanged(change(previous, current));
    return logger;
  };

  it('warns when the balance reaches the minimum', () => {
    expect(run(11, 10).warn).toHaveBeenCalledWith('"Feed" is low: 10 KG (minimum 10)');
  });

  it('reports the recovery', () => {
    const logger = run(5, 30);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith('"Feed" is back above its minimum: 30 KG (minimum 10)');
  });

  it.each([
    [50, 40],
    [8, 5],
    [5, 8],
  ])('stays silent when %d -> %d does not cross the minimum', (previous, current) => {
    const logger = run(previous, current);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.log).not.toHaveBeenCalled();
  });
});
