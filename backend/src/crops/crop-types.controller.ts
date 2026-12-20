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
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ALL_ROLES, MANAGE_ROLES, Roles } from '../common/auth/roles.decorator';
import { Paginated } from '../common/pagination/pagination-query.dto';
import { ApiPaginatedResponse } from '../common/swagger/api-paginated-response';
import { CropTypesService } from './crop-types.service';
import {
  CreateCropTypeDto,
  CropTypeResponseDto,
  ListCropTypesQueryDto,
  UpdateCropTypeDto,
} from './dto/crop-type.dto';

@ApiTags('crop-types')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Role not allowed' })
@Controller('crop-types')
export class CropTypesController {
  constructor(private readonly cropTypes: CropTypesService) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiPaginatedResponse(CropTypeResponseDto)
  list(@Query() query: ListCropTypesQueryDto): Promise<Paginated<CropTypeResponseDto>> {
    return this.cropTypes.list(query);
  }

  @Post()
  @Roles(...MANAGE_ROLES)
  @ApiCreatedResponse({ type: CropTypeResponseDto })
  @ApiConflictResponse({ description: 'Crop type name already exists' })
  create(@Body() dto: CreateCropTypeDto): Promise<CropTypeResponseDto> {
    return this.cropTypes.create(dto);
  }

  @Patch(':id')
  @Roles(...MANAGE_ROLES)
  @ApiOkResponse({ type: CropTypeResponseDto })
  @ApiNotFoundResponse()
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCropTypeDto,
  ): Promise<CropTypeResponseDto> {
    return this.cropTypes.update(id, dto);
  }

  @Get(':id')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Get a crop type, archived or not (history stays readable)' })
  @ApiOkResponse({ type: CropTypeResponseDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string): Promise<CropTypeResponseDto> {
    return this.cropTypes.get(id);
  }

  @Post(':id/archive')
  @Roles(...MANAGE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Archive (soft delete) a crop type',
    description:
      'The crop type and the plantings that used it are kept. Archived crop types are hidden ' +
      'from the default list (use ?archived=true|all) and new plantings with them return 409; ' +
      'plantings already running are not affected. Idempotent.',
  })
  @ApiOkResponse({ type: CropTypeResponseDto })
  @ApiNotFoundResponse()
  archive(@Param('id', ParseUUIDPipe) id: string): Promise<CropTypeResponseDto> {
    return this.cropTypes.archive(id);
  }

  @Post(':id/restore')
  @Roles(...MANAGE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore an archived crop type. Idempotent.' })
  @ApiOkResponse({ type: CropTypeResponseDto })
  @ApiNotFoundResponse()
  restore(@Param('id', ParseUUIDPipe) id: string): Promise<CropTypeResponseDto> {
    return this.cropTypes.restore(id);
  }
}
