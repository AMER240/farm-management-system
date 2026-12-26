import {
  Body,
  Controller,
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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../common/auth/auth.decorator';
import { ALL_ROLES, MANAGE_ROLES } from '../common/auth/roles.decorator';
import { Paginated } from '../common/pagination/pagination-query.dto';
import { ApiPaginatedResponse } from '../common/swagger/api-paginated-response';
import {
  CreateFieldDto,
  FieldResponseDto,
  ListFieldsQueryDto,
  UpdateFieldDto,
} from './dto/field.dto';
import { FieldsService } from './fields.service';

@ApiTags('fields')
@Controller('fields')
export class FieldsController {
  constructor(private readonly fields: FieldsService) {}

  @Get()
  @Auth(...ALL_ROLES)
  @ApiPaginatedResponse(FieldResponseDto)
  list(@Query() query: ListFieldsQueryDto): Promise<Paginated<FieldResponseDto>> {
    return this.fields.list(query);
  }

  @Post()
  @Auth(...MANAGE_ROLES)
  @ApiCreatedResponse({ type: FieldResponseDto })
  @ApiConflictResponse({ description: 'Field name already exists' })
  create(@Body() dto: CreateFieldDto): Promise<FieldResponseDto> {
    return this.fields.create(dto);
  }

  @Get(':id')
  @Auth(...ALL_ROLES)
  @ApiOkResponse({ type: FieldResponseDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string): Promise<FieldResponseDto> {
    return this.fields.get(id);
  }

  @Patch(':id')
  @Auth(...MANAGE_ROLES)
  @ApiOkResponse({ type: FieldResponseDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Field name already exists' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFieldDto,
  ): Promise<FieldResponseDto> {
    return this.fields.update(id, dto);
  }

  @Post(':id/archive')
  @Auth(...MANAGE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Archive (soft delete) a field',
    description:
      'The field and its planting/harvest history are kept and stay readable (GET by id, ' +
      'plantings filtered by fieldId). Archived fields are hidden from the default list ' +
      '(use ?archived=true|all) and new plantings or harvests on them return 409. Idempotent.',
  })
  @ApiOkResponse({ type: FieldResponseDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'The field has an active (PLANTED/GROWING) planting' })
  archive(@Param('id', ParseUUIDPipe) id: string): Promise<FieldResponseDto> {
    return this.fields.archive(id);
  }

  @Post(':id/restore')
  @Auth(...MANAGE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore an archived field. Idempotent.' })
  @ApiOkResponse({ type: FieldResponseDto })
  @ApiNotFoundResponse()
  restore(@Param('id', ParseUUIDPipe) id: string): Promise<FieldResponseDto> {
    return this.fields.restore(id);
  }
}
