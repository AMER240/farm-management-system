import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ALL_ROLES, MANAGE_ROLES, Roles } from '../common/auth/roles.decorator';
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
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Role not allowed' })
@Controller('fields')
export class FieldsController {
  constructor(private readonly fields: FieldsService) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiPaginatedResponse(FieldResponseDto)
  list(@Query() query: ListFieldsQueryDto): Promise<Paginated<FieldResponseDto>> {
    return this.fields.list(query);
  }

  @Post()
  @Roles(...MANAGE_ROLES)
  @ApiCreatedResponse({ type: FieldResponseDto })
  @ApiConflictResponse({ description: 'Field name already exists' })
  create(@Body() dto: CreateFieldDto): Promise<FieldResponseDto> {
    return this.fields.create(dto);
  }

  @Get(':id')
  @Roles(...ALL_ROLES)
  @ApiOkResponse({ type: FieldResponseDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string): Promise<FieldResponseDto> {
    return this.fields.get(id);
  }

  @Patch(':id')
  @Roles(...MANAGE_ROLES)
  @ApiOkResponse({ type: FieldResponseDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Field name already exists' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFieldDto,
  ): Promise<FieldResponseDto> {
    return this.fields.update(id, dto);
  }
}
