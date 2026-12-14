import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { ArchivableListQueryDto } from '../../common/archive/archive';
import { IsDateOnly } from '../../common/validation/date-only';
import { Trim } from '../../common/validation/query-transforms';

export class CreateHealthRecordDto {
  @ApiProperty({ example: 'Mastitis', maxLength: 200 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  diagnosis: string;

  @ApiPropertyOptional({ example: 'Antibiotic course, 5 days', maxLength: 1000, nullable: true })
  @Trim()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  treatment?: string | null;

  @ApiProperty({
    example: '2026-12-10',
    description: 'YYYY-MM-DD, between the birthDate and today',
  })
  @IsDateOnly()
  recordDate: string;

  @ApiPropertyOptional({ example: 'Re-check on 2026-12-15', maxLength: 2000, nullable: true })
  @Trim()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(2000)
  @IsOptional()
  notes?: string | null;
}

export class UpdateHealthRecordDto {
  @ApiPropertyOptional({ example: 'Mastitis (recovered)', maxLength: 200 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @ValidateIf((_o, value) => value !== undefined)
  diagnosis?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 1000, description: 'null clears it' })
  @Trim()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  treatment?: string | null;

  @ApiPropertyOptional({ example: '2026-12-11' })
  @IsDateOnly()
  @ValidateIf((_o, value) => value !== undefined)
  recordDate?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000, description: 'null clears it' })
  @Trim()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(2000)
  @IsOptional()
  notes?: string | null;
}

export class ListHealthRecordsQueryDto extends ArchivableListQueryDto {
  @ApiPropertyOptional({ example: '2026-01-01', description: 'recordDate >= from' })
  @IsDateOnly()
  @IsOptional()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'recordDate <= to' })
  @IsDateOnly()
  @IsOptional()
  to?: string;
}

export class HealthRecordResponseDto {
  @ApiProperty({ example: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d' }) id: string;
  @ApiProperty({ example: '5f0c6a2e-1b7d-4c3e-9a8f-2d4b6c8e0a1f' }) animalId: string;
  @ApiProperty({ example: 'Mastitis' }) diagnosis: string;
  @ApiProperty({ example: 'Antibiotic course, 5 days', nullable: true }) treatment: string | null;
  @ApiProperty({ example: '2026-12-10' }) recordDate: string;
  @ApiProperty({ example: null, nullable: true }) notes: string | null;
  @ApiProperty({ example: false }) isArchived: boolean;
  @ApiProperty({ example: null, nullable: true, description: 'ISO timestamp, null when active' })
  archivedAt: string | null;
  @ApiProperty({ example: '2026-12-10T09:00:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-12-10T09:00:00.000Z' }) updatedAt: string;
}
