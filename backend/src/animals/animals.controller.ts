import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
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
import { AnimalsService } from './animals.service';
import {
  AnimalResponseDto,
  CreateAnimalDto,
  ListAnimalsQueryDto,
  UpdateAnimalDto,
} from './dto/animal.dto';

@ApiTags('animals')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'WORKER may only read' })
@Controller('animals')
export class AnimalsController {
  constructor(private readonly animals: AnimalsService) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'List animals, filtered by type, status and tag' })
  @ApiPaginatedResponse(AnimalResponseDto)
  list(@Query() query: ListAnimalsQueryDto): Promise<Paginated<AnimalResponseDto>> {
    return this.animals.list(query);
  }

  @Post()
  @Roles(...MANAGE_ROLES)
  @ApiOperation({ summary: 'Register an animal (starts ACTIVE)' })
  @ApiCreatedResponse({ type: AnimalResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed or birthDate in the future' })
  @ApiConflictResponse({ description: 'tagNumber already exists' })
  create(@Body() dto: CreateAnimalDto): Promise<AnimalResponseDto> {
    return this.animals.create(dto);
  }

  @Get(':id')
  @Roles(...ALL_ROLES)
  @ApiOkResponse({ type: AnimalResponseDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AnimalResponseDto> {
    return this.animals.get(id);
  }

  @Patch(':id')
  @Roles(...MANAGE_ROLES)
  @ApiOperation({
    summary: 'Edit details and/or change status (SOLD/DECEASED archive the animal)',
  })
  @ApiOkResponse({ type: AnimalResponseDto })
  @ApiNotFoundResponse()
  @ApiBadRequestResponse({ description: 'Invalid birthDate' })
  @ApiConflictResponse({
    description:
      'Duplicate tagNumber, invalid status transition, animal is archived, or type change after production records exist',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnimalDto,
  ): Promise<AnimalResponseDto> {
    return this.animals.update(id, dto);
  }
}
