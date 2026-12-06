import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/validation/query-transforms';
import { UserRefDto } from './task.dto';

export class CreateTaskCommentDto {
  @ApiProperty({ example: 'Replaced the seal, testing tomorrow.', maxLength: 2000 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content: string;
}

export class TaskCommentResponseDto {
  @ApiProperty({ example: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d' }) id: string;
  @ApiProperty({ example: '8b7a6f5e-4d3c-4b2a-9f0e-1d2c3b4a5f6e' }) taskId: string;
  @ApiProperty({ type: UserRefDto }) user: UserRefDto;
  @ApiProperty({ example: 'Replaced the seal, testing tomorrow.' }) content: string;
  @ApiProperty({ example: '2026-12-06T15:20:00.000Z' }) createdAt: string;
}
