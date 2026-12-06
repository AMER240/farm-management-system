import { BadRequestException } from '@nestjs/common';
import {
  addDays,
  diffDays,
  formatDateOnly,
  parseDateOnly,
  todayUtc,
} from '../../common/validation/date-only';

export const DEFAULT_RANGE_DAYS = 30;
export const MAX_RANGE_DAYS = 366;

/** Inclusive UTC date range used by every report. */
export class ReportRange {
  private constructor(
    readonly from: Date,
    readonly to: Date,
  ) {}

  /** Defaults: to = today (UTC), from = to - 29 days (last 30 days inclusive). */
  static resolve(
    from: string | undefined,
    to: string | undefined,
    now: Date = new Date(),
  ): ReportRange {
    const end = to ? parseDateOnly(to) : todayUtc(now);
    const start = from ? parseDateOnly(from) : addDays(end, -(DEFAULT_RANGE_DAYS - 1));
    if (start > end) throw new BadRequestException('from must be on or before to');
    const range = new ReportRange(start, end);
    if (range.days > MAX_RANGE_DAYS) {
      throw new BadRequestException(`Date range cannot exceed ${MAX_RANGE_DAYS} days`);
    }
    return range;
  }

  get days(): number {
    return diffDays(this.from, this.to) + 1;
  }

  /** Every day of the range as YYYY-MM-DD, used to build dense series. */
  eachDay(): string[] {
    return Array.from({ length: this.days }, (_, i) => formatDateOnly(addDays(this.from, i)));
  }

  toJSON(): { from: string; to: string; days: number } {
    return { from: formatDateOnly(this.from), to: formatDateOnly(this.to), days: this.days };
  }
}
