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
}
