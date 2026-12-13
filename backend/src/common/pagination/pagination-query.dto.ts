import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export class PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGE_SIZE, default: DEFAULT_PAGE_SIZE })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  @IsOptional()
  limit: number = DEFAULT_PAGE_SIZE;
}

/** Shared list envelope: `{ items, total, page, limit }`. */
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export const toSkipTake = (q: PaginationQueryDto): { skip: number; take: number } => ({
  skip: (q.page - 1) * q.limit,
  take: q.limit,
});

export const paginated = <T>(items: T[], total: number, q: PaginationQueryDto): Paginated<T> => ({
  items,
  total,
  page: q.page,
  limit: q.limit,
});
