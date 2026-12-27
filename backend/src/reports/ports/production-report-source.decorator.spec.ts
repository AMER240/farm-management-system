import { Prisma } from '@prisma/client';
import { SlowQueryLoggingProductionReportSource } from './production-report-source.decorator';
import { ProductionReportSource } from './production-report.source';

const FROM = new Date('2026-12-01T00:00:00Z');
const TO = new Date('2026-12-02T00:00:00Z');
const TOTALS = [{ product: 'MILK', unit: 'LITER', quantity: new Prisma.Decimal('1.5') }];

function setup(elapsedMs: number, inner: Partial<ProductionReportSource> = {}) {
  const source = {
    totals: jest.fn().mockResolvedValue(TOTALS),
    daily: jest.fn().mockResolvedValue([]),
    ...inner,
  };
  const logger = { warn: jest.fn() };
  const clock = jest
    .fn()
    .mockReturnValueOnce(1000)
    .mockReturnValueOnce(1000 + elapsedMs);
  const decorated = new SlowQueryLoggingProductionReportSource(source, logger, 100, clock);
  return { source, logger, decorated };
}

describe('SlowQueryLoggingProductionReportSource (GoF Decorator)', () => {
  it('forwards the call and returns the wrapped result unchanged', async () => {
    const { source, logger, decorated } = setup(99);
    await expect(decorated.totals(FROM, TO)).resolves.toBe(TOTALS);
    expect(source.totals).toHaveBeenCalledWith(FROM, TO);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('warns once the threshold is reached', async () => {
    const { source, logger, decorated } = setup(100);
    await decorated.daily(FROM, TO);
    expect(source.daily).toHaveBeenCalledWith(FROM, TO);
    expect(logger.warn).toHaveBeenCalledWith('Slow query: daily took 100 ms');
  });

  it('keeps the original error and still reports a slow failure', async () => {
    const error = new Error('database down');
    const { logger, decorated } = setup(250, { totals: jest.fn().mockRejectedValue(error) });
    await expect(decorated.totals(FROM, TO)).rejects.toBe(error);
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it('can wrap another decorator, because both are report sources', async () => {
    const { decorated } = setup(0);
    const stacked = new SlowQueryLoggingProductionReportSource(decorated, { warn: jest.fn() });
    await expect(stacked.totals(FROM, TO)).resolves.toBe(TOTALS);
  });
});
