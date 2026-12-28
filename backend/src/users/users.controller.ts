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
import { Role } from '@prisma/client';
import { Auth } from '../common/auth/auth.decorator';
import { MANAGE_ROLES } from '../common/auth/roles.decorator';
import { ApiPaginatedResponse } from '../common/swagger/api-paginated-response';
import {
  AssignableUserDto,
  CreateUserDto,
  ListUsersQueryDto,
  UpdateUserDto,
  UserResponseDto,
} from './dto/user.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBadRequestResponse()
@Auth(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiPaginatedResponse(UserResponseDto)
  list(@Query() query: ListUsersQueryDto) {
    return this.users.list(query);
  }

  @Post()
  @ApiCreatedResponse({ type: UserResponseDto })
  @ApiConflictResponse({ description: 'Email is already in use' })
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }

  @Get('assignable')
  @Auth(...MANAGE_ROLES)
  @ApiOperation({ summary: 'List active assignees, with optional name search' })
  @ApiPaginatedResponse(AssignableUserDto)
  listAssignable(@Query() query: ListUsersQueryDto) {
    return this.users.listAssignable(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: UserResponseDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: UserResponseDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Duplicate email or removal of the last active ADMIN' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto) {
    return this.users.update(id, dto);
  }
}
