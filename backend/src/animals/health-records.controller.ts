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
  @ApiOperation({ summary: "List an animal's health records, newest first" })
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

  @Delete(':recordId')
  @Roles(...MANAGE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ): Promise<void> {
    return this.records.remove(animalId, recordId);
  }
}
