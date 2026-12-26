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
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { Auth } from '../common/auth/auth.decorator';
import { ALL_ROLES, MANAGE_ROLES } from '../common/auth/roles.decorator';
import { Paginated, PaginationQueryDto } from '../common/pagination/pagination-query.dto';
import { ApiPaginatedResponse } from '../common/swagger/api-paginated-response';
import {
  CreateInventoryItemDto,
  InventoryItemResponseDto,
  ListInventoryItemsQueryDto,
  UpdateInventoryItemDto,
} from './dto/inventory-item.dto';
import {
  CreateStockMovementDto,
  ListStockMovementsQueryDto,
  StockMovementResponseDto,
} from './dto/stock-movement.dto';
import { InventoryService } from './inventory.service';

@ApiTags('inventory')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('items')
  @Auth(...ALL_ROLES)
  @ApiPaginatedResponse(InventoryItemResponseDto)
  listItems(
    @Query() query: ListInventoryItemsQueryDto,
  ): Promise<Paginated<InventoryItemResponseDto>> {
    return this.inventory.listItems(query);
  }

  @Post('items')
  @Auth(...MANAGE_ROLES)
  @ApiOperation({
    summary: 'Create an item (balance starts at 0; record the opening balance with an IN movement)',
  })
  @ApiCreatedResponse({ type: InventoryItemResponseDto })
  @ApiConflictResponse({ description: 'Item name already exists' })
  createItem(@Body() dto: CreateInventoryItemDto): Promise<InventoryItemResponseDto> {
    return this.inventory.createItem(dto);
  }

  @Get('items/:id')
  @Auth(...ALL_ROLES)
  @ApiOkResponse({ type: InventoryItemResponseDto })
  @ApiNotFoundResponse()
  getItem(@Param('id', ParseUUIDPipe) id: string): Promise<InventoryItemResponseDto> {
    return this.inventory.getItem(id);
  }

  @Patch('items/:id')
  @Auth(...MANAGE_ROLES)
  @ApiOkResponse({ type: InventoryItemResponseDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Unit change after movements, or duplicate name' })
  updateItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInventoryItemDto,
  ): Promise<InventoryItemResponseDto> {
    return this.inventory.updateItem(id, dto);
  }

  @Post('items/:id/archive')
  @Auth(...MANAGE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Archive (soft delete) an item',
    description:
      'The item and its stock movement history are kept. Archived items are hidden from the ' +
      'default list (use ?archived=true|all) and from low-stock alerts, and new movements ' +
      'for them return 409. Idempotent.',
  })
  @ApiOkResponse({ type: InventoryItemResponseDto })
  @ApiNotFoundResponse()
  archiveItem(@Param('id', ParseUUIDPipe) id: string): Promise<InventoryItemResponseDto> {
    return this.inventory.archiveItem(id);
  }

  @Post('items/:id/restore')
  @Auth(...MANAGE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore an archived item. Idempotent.' })
  @ApiOkResponse({ type: InventoryItemResponseDto })
  @ApiNotFoundResponse()
  restoreItem(@Param('id', ParseUUIDPipe) id: string): Promise<InventoryItemResponseDto> {
    return this.inventory.restoreItem(id);
  }

  @Get('movements')
  @Auth(...ALL_ROLES)
  @ApiOperation({ summary: 'Movement history, newest first' })
  @ApiPaginatedResponse(StockMovementResponseDto)
  listMovements(
    @Query() query: ListStockMovementsQueryDto,
  ): Promise<Paginated<StockMovementResponseDto>> {
    return this.inventory.listMovements(query);
  }

  @Post('movements')
  @Auth(...MANAGE_ROLES)
  @ApiOperation({
    summary: 'Record an immutable IN/OUT movement; corrections use an opposite movement',
  })
  @ApiCreatedResponse({ type: StockMovementResponseDto })
  @ApiNotFoundResponse({ description: 'Item not found' })
  @ApiBadRequestResponse({ description: 'Invalid quantity (e.g. fractional PIECE)' })
  @ApiConflictResponse({ description: 'Insufficient stock, or the item is archived' })
  createMovement(
    @Body() dto: CreateStockMovementDto,
    @CurrentUser() user: AuthUser,
  ): Promise<StockMovementResponseDto> {
    return this.inventory.createMovement(dto, user);
  }

  @Get('alerts')
  @Auth(...ALL_ROLES)
  @ApiOperation({ summary: 'Active (non-archived) items whose currentQuantity <= minQuantity' })
  @ApiPaginatedResponse(InventoryItemResponseDto)
  listAlerts(@Query() query: PaginationQueryDto): Promise<Paginated<InventoryItemResponseDto>> {
    return this.inventory.listAlerts(query);
  }
}
