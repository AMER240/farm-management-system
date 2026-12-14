import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ALL_ROLES, MANAGE_ROLES, Roles } from '../common/auth/roles.decorator';
import { Paginated, PaginationQueryDto } from '../common/pagination/pagination-query.dto';
import { ApiPaginatedResponse } from '../common/swagger/api-paginated-response';
import { CreateHarvestDto, HarvestResponseDto } from './dto/harvest.dto';
import {
  CreatePlantingDto,
  ListPlantingsQueryDto,
  PlantingResponseDto,
  UpdatePlantingDto,
} from './dto/planting.dto';
import { PlantingsService } from './plantings.service';

@ApiTags('plantings')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Role not allowed' })
@Controller('plantings')
export class PlantingsController {
  constructor(private readonly plantings: PlantingsService) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiPaginatedResponse(PlantingResponseDto)
  list(@Query() query: ListPlantingsQueryDto): Promise<Paginated<PlantingResponseDto>> {
    return this.plantings.list(query);
  }

  @Post()
  @Roles(...MANAGE_ROLES)
  @ApiCreatedResponse({ type: PlantingResponseDto })
  @ApiNotFoundResponse({ description: 'Field or crop type not found' })
  @ApiConflictResponse({
    description:
      'Field already has an active planting / overlaps previous cycle, or the field or crop ' +
      'type is archived',
  })
  @ApiBadRequestResponse({ description: 'expectedHarvestDate before plantingDate' })
  create(@Body() dto: CreatePlantingDto): Promise<PlantingResponseDto> {
    return this.plantings.create(dto);
  }

  @Get(':id')
  @Roles(...ALL_ROLES)
  @ApiOkResponse({ type: PlantingResponseDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string): Promise<PlantingResponseDto> {
    return this.plantings.get(id);
  }

  @Patch(':id')
  @Roles(...MANAGE_ROLES)
  @ApiOkResponse({ type: PlantingResponseDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Invalid status transition or closed planting' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlantingDto,
  ): Promise<PlantingResponseDto> {
    return this.plantings.update(id, dto);
  }

  @Get(':id/harvests')
  @Roles(...ALL_ROLES)
  @ApiPaginatedResponse(HarvestResponseDto)
  @ApiNotFoundResponse()
  listHarvests(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<HarvestResponseDto>> {
    return this.plantings.listHarvests(id, query);
  }

  @Post(':id/harvests')
  @Roles(...MANAGE_ROLES)
  @ApiCreatedResponse({ type: HarvestResponseDto })
  @ApiNotFoundResponse()
  @ApiBadRequestResponse({ description: 'harvestDate before planting or in the future' })
  @ApiConflictResponse({
    description: 'Planting cancelled, cycle closed by a newer planting, or field archived',
  })
  createHarvest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateHarvestDto,
  ): Promise<HarvestResponseDto> {
    return this.plantings.createHarvest(id, dto);
  }
}
