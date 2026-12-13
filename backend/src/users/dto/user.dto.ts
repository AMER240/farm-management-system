import { Role } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { Trim } from '../../common/validation/query-transforms';

/** Upper bounds keep Argon2 work and stored values bounded. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export class UserCredentialsDto {
  @ApiProperty({ example: 'worker@farm.local' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'demo-password', format: 'password', writeOnly: true })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password: string;
}

export class CreateUserDto extends UserCredentialsDto {
  // Login accepts any stored password; new passwords must meet the minimum length.
  // Redeclare every rule: class-validator drops inherited rules for an overridden property.
  @ApiProperty({
    example: 'demo-password',
    format: 'password',
    writeOnly: true,
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
  })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  declare password: string;

  @ApiProperty({ example: 'Demo Worker', maxLength: 100 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: Role, example: Role.WORKER })
  @IsEnum(Role)
  role: Role;

  @ApiPropertyOptional({ default: true, example: true })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsBoolean()
  active?: boolean;
}

export class UpdateUserDto extends PartialType(CreateUserDto, { skipNullProperties: false }) {}

export class ListUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'demo' })
  @Trim()
  @IsOptional()
  @IsString()
  search?: string;
}

export class AssignableUserDto {
  @ApiProperty({ format: 'uuid', example: '1c9a63df-884e-400e-86ac-605cbc85760c' })
  id: string;

  @ApiProperty({ example: 'Demo Worker' })
  name: string;

  @ApiProperty({ enum: Role, example: Role.WORKER })
  role: Role;
}

export class UserResponseDto extends AssignableUserDto {
  @ApiProperty({ example: 'worker@farm.local' })
  email: string;

  @ApiProperty({ example: true })
  active: boolean;

  @ApiProperty({ example: '2026-12-01T09:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-01T09:00:00.000Z' })
  updatedAt: Date;
}
