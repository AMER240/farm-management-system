import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ALL_ROLES, MANAGE_ROLES, Roles } from '../common/auth/roles.decorator';
import { Paginated } from '../common/pagination/pagination-query.dto';
import { ApiPaginatedResponse } from '../common/swagger/api-paginated-response';
import {
  CreateHealthRecordDto,
  HealthRecordResponseDto,
  ListHealthRecordsQueryDto,
  UpdateHealthRecordDto,
} from './dto/health-record.dto';
import { HealthRecordsService } from './health-records.service';

@ApiTags('animals')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'WORKER may only read' })
@ApiNotFoundResponse({ description: 'Animal not found, or the record belongs to another animal' })
@Controller('animals/:animalId/health-records')
export class HealthRecordsController {
  constructor(private readonly records: HealthRecordsService) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiOperation({
    summary: "List an animal's health records, newest first",
    description: 'Archived records are excluded unless ?archived=true (only) or all.',
  })
  @ApiPaginatedResponse(HealthRecordResponseDto)
  list(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: ListHealthRecordsQueryDto,
  ): Promise<Paginated<HealthRecordResponseDto>> {
    return this.records.list(animalId, query);
  }

  @Post()
  @Roles(...MANAGE_ROLES)
  @ApiCreatedResponse({ type: HealthRecordResponseDto })
  @ApiBadRequestResponse({ description: 'recordDate in the future or before birthDate' })
  @ApiConflictResponse({ description: 'Animal is archived (SOLD/DECEASED)' })
  create(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Body() dto: CreateHealthRecordDto,
  ): Promise<HealthRecordResponseDto> {
    return this.records.create(animalId, dto);
  }

  @Patch(':recordId')
  @Roles(...MANAGE_ROLES)
  @ApiOkResponse({ type: HealthRecordResponseDto })
  @ApiBadRequestResponse({ description: 'recordDate in the future or before birthDate' })
  update(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() dto: UpdateHealthRecordDto,
  ): Promise<HealthRecordResponseDto> {
    return this.records.update(animalId, recordId, dto);
  }

  @Post(':recordId/archive')
  @Roles(...MANAGE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Archive (soft delete) a health record',
    description:
      'The record and its link to the animal are kept; it is hidden from the default list ' +
      '(use ?archived=true|all). Idempotent. Allowed for archived animals too.',
  })
  @ApiOkResponse({ type: HealthRecordResponseDto })
  archive(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ): Promise<HealthRecordResponseDto> {
    return this.records.archive(animalId, recordId);
  }

  @Post(':recordId/restore')
  @Roles(...MANAGE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore an archived health record. Idempotent.' })
  @ApiOkResponse({ type: HealthRecordResponseDto })
  restore(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ): Promise<HealthRecordResponseDto> {
    return this.records.restore(animalId, recordId);
  }

  /** Kept for existing clients: DELETE archives the record, it never removes the row. */
  @Delete(':recordId')
  @Roles(...MANAGE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Archive a health record (deprecated alias of POST .../archive)',
    description: 'Soft delete: the record is archived, not physically deleted.',
    deprecated: true,
  })
  @ApiNoContentResponse()
  async remove(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ): Promise<void> {
    await this.records.archive(animalId, recordId);
  }
}
