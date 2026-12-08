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
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { Trim } from '../../common/validation/query-transforms';

export class UserCredentialsDto {
  @ApiProperty({ example: 'worker@farm.local' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'demo-password', format: 'password', writeOnly: true })
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class CreateUserDto extends UserCredentialsDto {
  @ApiProperty({ example: 'Demo Worker' })
  @Trim()
  @IsString()
  @IsNotEmpty()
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
