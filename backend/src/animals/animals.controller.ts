import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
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
import { AnimalsService } from './animals.service';
import {
  AnimalResponseDto,
  CreateAnimalDto,
  ListAnimalsQueryDto,
  UpdateAnimalDto,
} from './dto/animal.dto';

@ApiTags('animals')
@Controller('animals')
export class AnimalsController {
  constructor(private readonly animals: AnimalsService) {}

  @Get()
  @Auth(...ALL_ROLES)
  @ApiOperation({ summary: 'List animals, filtered by type, status and tag' })
  @ApiPaginatedResponse(AnimalResponseDto)
  list(@Query() query: ListAnimalsQueryDto): Promise<Paginated<AnimalResponseDto>> {
    return this.animals.list(query);
  }

  @Post()
  @Auth(...MANAGE_ROLES)
  @ApiOperation({ summary: 'Register an animal (starts ACTIVE)' })
  @ApiCreatedResponse({ type: AnimalResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed or birthDate in the future' })
  @ApiConflictResponse({ description: 'tagNumber already exists' })
  create(@Body() dto: CreateAnimalDto): Promise<AnimalResponseDto> {
    return this.animals.create(dto);
  }

  @Get(':id')
  @Auth(...ALL_ROLES)
  @ApiOkResponse({ type: AnimalResponseDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AnimalResponseDto> {
    return this.animals.get(id);
  }

  @Patch(':id')
  @Auth(...MANAGE_ROLES)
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
