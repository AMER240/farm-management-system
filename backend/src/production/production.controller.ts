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
  CreateProductionRecordDto,
  ListProductionRecordsQueryDto,
  ProductionRecordResponseDto,
  ProductionSummaryQueryDto,
  ProductionSummaryResponseDto,
  UpdateProductionRecordDto,
} from './dto/production-record.dto';
import { ProductionService } from './production.service';

const RULES =
  'MILK (LITER) from COW/SHEEP/GOAT, EGGS (whole PIECE) from CHICKEN; recordDate between birthDate and today';

@ApiTags('production')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Role not allowed' })
@ApiNotFoundResponse({ description: 'Animal or production record not found' })
@Controller('animals/:animalId/production-records')
export class ProductionController {
  constructor(private readonly production: ProductionService) {}

  @Get()
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Production records of an animal, newest recordDate first' })
  @ApiPaginatedResponse(ProductionRecordResponseDto)
  list(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: ListProductionRecordsQueryDto,
  ): Promise<Paginated<ProductionRecordResponseDto>> {
    return this.production.list(animalId, query);
  }

  @Get('summary')
  @Roles(...ALL_ROLES)
  @ApiOperation({ summary: 'Totals per product and unit for an animal (units are never mixed)' })
  @ApiOkResponse({ type: ProductionSummaryResponseDto })
  summary(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: ProductionSummaryQueryDto,
  ): Promise<ProductionSummaryResponseDto> {
    return this.production.summary(animalId, query);
  }

  @Post()
  @Roles(...MANAGE_ROLES)
  @ApiOperation({ summary: `Record production. ${RULES}` })
  @ApiCreatedResponse({ type: ProductionRecordResponseDto })
  @ApiBadRequestResponse({
    description: 'Wrong product for the species, wrong unit, fractional eggs or a future date',
  })
  @ApiConflictResponse({ description: 'Animal is SOLD or DECEASED' })
  create(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Body() dto: CreateProductionRecordDto,
  ): Promise<ProductionRecordResponseDto> {
    return this.production.create(animalId, dto);
  }

  @Get(':recordId')
  @Roles(...ALL_ROLES)
  @ApiOkResponse({ type: ProductionRecordResponseDto })
  get(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ): Promise<ProductionRecordResponseDto> {
    return this.production.get(animalId, recordId);
  }

  @Patch(':recordId')
  @Roles(...MANAGE_ROLES)
  @ApiOperation({ summary: `Correct a record (also allowed for archived animals). ${RULES}` })
  @ApiOkResponse({ type: ProductionRecordResponseDto })
  @ApiBadRequestResponse({
    description: 'Wrong product for the species, wrong unit, fractional eggs or a future date',
  })
  update(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() dto: UpdateProductionRecordDto,
  ): Promise<ProductionRecordResponseDto> {
    return this.production.update(animalId, recordId, dto);
  }

  @Delete(':recordId')
  @Roles(...MANAGE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Deleted' })
  remove(
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
  ): Promise<void> {
    return this.production.remove(animalId, recordId);
  }
}
