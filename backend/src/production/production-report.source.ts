import { Injectable } from '@nestjs/common';
import {
  DailyProductionAmount,
  ProductionAmount,
  ProductionReportSource,
} from '../reports/ports/production-report.source';
import { recordDateRange, ProductionRepository } from './production.repository';

/**
 * BE-04 implementation of the BE-08 reporting port. Aggregation happens in the
 * database with groupBy over product AND unit, so different units are never
 * added together. `product` is the ProductType value (MILK, EGGS).
 */
@Injectable()
export class PrismaProductionReportSource implements ProductionReportSource {
  constructor(private readonly repo: ProductionRepository) {}

  async totals(from: Date, to: Date): Promise<ProductionAmount[]> {
    const rows = await this.repo.totals({ recordDate: recordDateRange(from, to) });
    return rows.map((r) => ({ product: r.productType, unit: r.unit, quantity: r.quantity }));
  }

  async daily(from: Date, to: Date): Promise<DailyProductionAmount[]> {
    const rows = await this.repo.daily({ recordDate: recordDateRange(from, to) });
    return rows.map((r) => ({
      date: r.recordDate,
      product: r.productType,
      unit: r.unit,
      quantity: r.quantity,
    }));
  }
}
