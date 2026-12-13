import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AnimalGender, AnimalStatus, AnimalType } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { IsDateOnly } from '../../common/validation/date-only';
import { Trim } from '../../common/validation/query-transforms';

/** Tags are trimmed and upper-cased so uniqueness is case-insensitive ("tr-001" = "TR-001"). */
const NormalizeTag = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value));

export class CreateAnimalDto {
  @ApiProperty({
    example: 'TR-0001',
    maxLength: 50,
    description: 'Unique ear tag. Trimmed and stored upper-case.',
  })
  @NormalizeTag()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  tagNumber: string;

  @ApiPropertyOptional({ example: 'Sarıkız', maxLength: 100, nullable: true })
  @Trim()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(100)
  @IsOptional()
  name?: string | null;

  @ApiProperty({ enum: AnimalType, example: AnimalType.COW })
  @IsEnum(AnimalType)
  type: AnimalType;

  @ApiProperty({ example: '2023-04-15', description: 'YYYY-MM-DD, today or earlier' })
  @IsDateOnly()
  birthDate: string;

  @ApiProperty({ enum: AnimalGender, example: AnimalGender.FEMALE })
  @IsEnum(AnimalGender)
  gender: AnimalGender;
}

export class UpdateAnimalDto {
  @ApiPropertyOptional({ example: 'TR-0001', maxLength: 50 })
  @NormalizeTag()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  @ValidateIf((_o, value) => value !== undefined)
  tagNumber?: string;

  @ApiPropertyOptional({ example: 'Sarıkız', nullable: true, description: 'null clears the name' })
  @Trim()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(100)
  @IsOptional()
  name?: string | null;

  @ApiPropertyOptional({
    enum: AnimalType,
    example: AnimalType.GOAT,
    description: 'Fixed once the animal has production records (409)',
  })
  @IsEnum(AnimalType)
  @ValidateIf((_o, value) => value !== undefined)
  type?: AnimalType;

  @ApiPropertyOptional({
    example: '2023-04-15',
    description:
      'YYYY-MM-DD, not in the future and not after the first health or production record',
  })
  @IsDateOnly()
  @ValidateIf((_o, value) => value !== undefined)
  birthDate?: string;

  @ApiPropertyOptional({ enum: AnimalGender })
  @IsEnum(AnimalGender)
  @ValidateIf((_o, value) => value !== undefined)
  gender?: AnimalGender;

  @ApiPropertyOptional({
    enum: AnimalStatus,
    example: AnimalStatus.SICK,
    description:
      'ACTIVE <-> SICK; ACTIVE/SICK -> SOLD or DECEASED (archives the animal). ' +
      'SOLD and DECEASED are final. Other transitions return 409.',
  })
  @IsEnum(AnimalStatus)
  @ValidateIf((_o, value) => value !== undefined)
  status?: AnimalStatus;
}

export class ListAnimalsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AnimalType })
  @IsEnum(AnimalType)
  @IsOptional()
  type?: AnimalType;

  @ApiPropertyOptional({ enum: AnimalStatus })
  @IsEnum(AnimalStatus)
  @IsOptional()
  status?: AnimalStatus;

  @ApiPropertyOptional({ example: 'TR-00', description: 'Case-insensitive partial tag match' })
  @Trim()
  @IsString()
  @MaxLength(50)
  @IsOptional()
  tag?: string;
}

export class AnimalResponseDto {
  @ApiProperty({ example: '5f0c6a2e-1b7d-4c3e-9a8f-2d4b6c8e0a1f' }) id: string;
  @ApiProperty({ example: 'TR-0001' }) tagNumber: string;
  @ApiProperty({ example: 'Sarıkız', nullable: true }) name: string | null;
  @ApiProperty({ enum: AnimalType, example: AnimalType.COW }) type: AnimalType;
  @ApiProperty({ example: '2023-04-15' }) birthDate: string;
  @ApiProperty({ enum: AnimalGender, example: AnimalGender.FEMALE }) gender: AnimalGender;
  @ApiProperty({ enum: AnimalStatus, example: AnimalStatus.ACTIVE }) status: AnimalStatus;
  @ApiProperty({ example: false, description: 'true for SOLD/DECEASED (read-only)' })
  isArchived: boolean;
  @ApiProperty({ example: '2026-12-13T08:00:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-12-13T08:00:00.000Z' }) updatedAt: string;
}
