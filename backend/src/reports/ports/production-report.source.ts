import { Prisma } from '@prisma/client';

export interface ProductionAmount {
  product: string;
  unit: string;
  quantity: Prisma.Decimal;
}

export interface DailyProductionAmount extends ProductionAmount {
  /** Midnight UTC of the production day. */
  date: Date;
}

/**
 * Port implemented by the animal production module (BE-04). Implementations
 * must aggregate in the database (groupBy) and never mix units: always group
 * by product AND unit. `from` and `to` are inclusive UTC dates.
 */
export interface ProductionReportSource {
  totals(from: Date, to: Date): Promise<ProductionAmount[]>;
  daily(from: Date, to: Date): Promise<DailyProductionAmount[]>;
}

export const PRODUCTION_REPORT_SOURCE = Symbol('PRODUCTION_REPORT_SOURCE');

/** Used until BE-04 provides a real implementation: reports no production. */
export class EmptyProductionReportSource implements ProductionReportSource {
  async totals(): Promise<ProductionAmount[]> {
    return [];
  }
  async daily(): Promise<DailyProductionAmount[]> {
    return [];
  }
}
