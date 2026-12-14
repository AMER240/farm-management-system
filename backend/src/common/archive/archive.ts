import { ConflictException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../pagination/pagination-query.dto';

/**
 * Which rows a list returns. Archived (soft-deleted) rows are hidden unless
 * the client asks for them explicitly.
 */
export enum ArchivedFilter {
  /** Only active rows (default). */
  ACTIVE = 'false',
  /** Only archived rows. */
  ARCHIVED = 'true',
  /** Active and archived rows. */
  ALL = 'all',
}

/** Pagination plus the shared `archived` filter for archivable resources. */
export class ArchivableListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ArchivedFilter,
    default: ArchivedFilter.ACTIVE,
    description: 'false = active only (default), true = archived only, all = both',
  })
  @IsEnum(ArchivedFilter)
  @IsOptional()
  archived?: ArchivedFilter = ArchivedFilter.ACTIVE;
}

/** Prisma `where` fragment for the `archived` filter. */
export function archivedWhere(filter: ArchivedFilter = ArchivedFilter.ACTIVE): {
  archivedAt?: null | { not: null };
} {
  switch (filter) {
    case ArchivedFilter.ARCHIVED:
      return { archivedAt: { not: null } };
    case ArchivedFilter.ALL:
      return {};
    default:
      return { archivedAt: null };
  }
}

/** Response fields shared by every archivable resource. */
export class ArchiveStateDto {
  @ApiProperty({ example: false }) isArchived: boolean;
  @ApiProperty({ example: null, nullable: true, description: 'ISO timestamp, null when active' })
  archivedAt: string | null;
}

export function toArchiveState(archivedAt: Date | null): ArchiveStateDto {
  return { isArchived: archivedAt !== null, archivedAt: archivedAt?.toISOString() ?? null };
}

/**
 * Archive lifecycle rules (soft delete). Archiving keeps the row and all its
 * relations; archived rows stay readable but cannot start new operations.
 * Archive and restore are idempotent: re-archiving keeps the first timestamp.
 */
export class ArchivePolicy {
  /** Blocks new operational use of an archived row (409). */
  static assertActive(archivedAt: Date | null, what: string): void {
    if (archivedAt !== null) {
      throw new ConflictException(`${what} is archived and cannot be used for new records`);
    }
  }
}
