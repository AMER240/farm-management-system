import { Logger } from '@nestjs/common';
import {
  DailyProductionAmount,
  ProductionAmount,
  ProductionReportSource,
} from './production-report.source';

/**
 * GoF Decorator (not a TypeScript @decorator): has the same interface as the
 * source it wraps and forwards every call to it. Subclasses add behaviour
 * around the calls, and can be stacked because each one is a source itself.
 */
export abstract class ProductionReportSourceDecorator implements ProductionReportSource {
  constructor(protected readonly inner: ProductionReportSource) {}

  totals(from: Date, to: Date): Promise<ProductionAmount[]> {
    return this.inner.totals(from, to);
  }

  daily(from: Date, to: Date): Promise<DailyProductionAmount[]> {
    return this.inner.daily(from, to);
  }
}

export const SLOW_REPORT_QUERY_MS = 500;

/** Warns when a production aggregate is slow. Results and errors are not changed. */
export class SlowQueryLoggingProductionReportSource extends ProductionReportSourceDecorator {
  constructor(
    inner: ProductionReportSource,
    private readonly logger: Pick<Logger, 'warn'> = new Logger('ProductionReportSource'),
    private readonly thresholdMs = SLOW_REPORT_QUERY_MS,
    private readonly clock: () => number = () => performance.now(),
  ) {
    super(inner);
  }

  override totals(from: Date, to: Date): Promise<ProductionAmount[]> {
    return this.timed('totals', () => super.totals(from, to));
  }

  override daily(from: Date, to: Date): Promise<DailyProductionAmount[]> {
    return this.timed('daily', () => super.daily(from, to));
  }

  private async timed<T>(query: string, run: () => Promise<T>): Promise<T> {
    const startedAt = this.clock();
    try {
      return await run();
    } finally {
      const elapsed = Math.round(this.clock() - startedAt);
      if (elapsed >= this.thresholdMs) this.logger.warn(`Slow query: ${query} took ${elapsed} ms`);
    }
  }
}
