import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskPriority, TaskStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { IsDateOnly } from '../../common/validation/date-only';
import { ToBoolean, Trim } from '../../common/validation/query-transforms';

export class CreateTaskDto {
  @ApiProperty({ example: 'Repair the irrigation pump', maxLength: 200 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ example: 'Pump in the north field leaks', maxLength: 2000 })
  @Trim()
  @IsString()
  @MaxLength(2000)
  @IsOptional()
  description?: string;

  @ApiProperty({
    example: '3e2d1c0b-9a8f-4e7d-6c5b-4a3f2e1d0c9b',
    description: 'Active user id (see GET /api/v1/users/assignable)',
  })
  @IsUUID()
  assignedToId: string;

  @ApiPropertyOptional({ enum: TaskPriority, default: TaskPriority.MEDIUM })
  @IsEnum(TaskPriority)
  @IsOptional()
  priority?: TaskPriority;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'YYYY-MM-DD, today or later' })
  @IsDateOnly()
  @IsOptional()
  dueDate?: string;
}

export class UpdateTaskDto {
  @ApiPropertyOptional({ example: 'Repair and test the irrigation pump', maxLength: 200 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @Trim()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(2000)
  @IsOptional()
  description?: string | null;

  @ApiPropertyOptional() @IsUUID() @IsOptional() assignedToId?: string;

  @ApiPropertyOptional({ enum: TaskPriority })
  @IsEnum(TaskPriority)
  @IsOptional()
  priority?: TaskPriority;

  @ApiPropertyOptional({
    example: '2026-12-22',
    nullable: true,
    description: 'null clears the due date',
  })
  @ValidateIf((_o, v) => v !== null)
  @IsDateOnly()
  @IsOptional()
  dueDate?: string | null;
}

export class UpdateTaskStatusDto {
  @ApiProperty({
    enum: TaskStatus,
    example: TaskStatus.IN_PROGRESS,
    description:
      'TODO -> IN_PROGRESS -> DONE. ADMIN/MANAGER may reopen (DONE/IN_PROGRESS -> TODO, DONE -> IN_PROGRESS).',
  })
  @IsEnum(TaskStatus)
  status: TaskStatus;
}

export class ListTasksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TaskStatus }) @IsEnum(TaskStatus) @IsOptional() status?: TaskStatus;

  @ApiPropertyOptional({ description: 'Ignored for WORKER (always own tasks)' })
  @IsUUID()
  @IsOptional()
  assignedToId?: string;

  @ApiPropertyOptional({ enum: TaskPriority })
  @IsEnum(TaskPriority)
  @IsOptional()
  priority?: TaskPriority;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'dueDate >= dueFrom' })
  @IsDateOnly()
  @IsOptional()
  dueFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'dueDate <= dueTo' })
  @IsDateOnly()
  @IsOptional()
  dueTo?: string;

  @ApiPropertyOptional({ description: 'true: only overdue tasks; false: exclude overdue tasks' })
  @ToBoolean()
  @IsBoolean()
  @IsOptional()
  overdue?: boolean;
}

export class UserRefDto {
  @ApiProperty({ example: '3e2d1c0b-9a8f-4e7d-6c5b-4a3f2e1d0c9b' }) id: string;
  @ApiProperty({ example: 'Field Worker' }) fullName: string;
}

export class TaskResponseDto {
  @ApiProperty({ example: '8b7a6f5e-4d3c-4b2a-9f0e-1d2c3b4a5f6e' }) id: string;
  @ApiProperty({ example: 'Repair the irrigation pump' }) title: string;
  @ApiProperty({ example: 'Pump in the north field leaks', nullable: true }) description:
    string | null;
  @ApiProperty({ enum: TaskStatus, example: TaskStatus.TODO }) status: TaskStatus;
  @ApiProperty({ enum: TaskPriority, example: TaskPriority.HIGH }) priority: TaskPriority;
  @ApiProperty({ example: '2026-12-20', nullable: true }) dueDate: string | null;
  @ApiProperty({ example: false }) isOverdue: boolean;
  @ApiProperty({ example: null, nullable: true }) completedAt: string | null;
  @ApiProperty({ type: UserRefDto }) assignedTo: UserRefDto;
  @ApiProperty({
    type: UserRefDto,
    example: { id: '7c1e2d3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f', fullName: 'Farm Manager' },
  })
  createdBy: UserRefDto;
  @ApiProperty({ example: 2 }) commentCount: number;
  @ApiProperty({ example: '2026-12-06T08:00:00.000Z' }) createdAt: string;
  @ApiProperty({ example: '2026-12-06T08:00:00.000Z' }) updatedAt: string;
}
