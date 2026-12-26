import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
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
import { CreateTaskCommentDto, TaskCommentResponseDto } from './dto/task-comment.dto';
import {
  CreateTaskDto,
  ListTasksQueryDto,
  TaskResponseDto,
  UpdateTaskDto,
  UpdateTaskStatusDto,
} from './dto/task.dto';
import { TasksService } from './tasks.service';

@ApiTags('tasks')
@ApiForbiddenResponse({
  description: 'Role not allowed, or WORKER accessing a task not assigned to them',
})
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  @Auth(...ALL_ROLES)
  @ApiOperation({ summary: 'List tasks (WORKER: own tasks only)' })
  @ApiPaginatedResponse(TaskResponseDto)
  list(
    @Query() query: ListTasksQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Paginated<TaskResponseDto>> {
    return this.tasks.list(query, user);
  }

  @Post()
  @Auth(...MANAGE_ROLES)
  @ApiCreatedResponse({ type: TaskResponseDto })
  @ApiNotFoundResponse({ description: 'Assignee not found' })
  @ApiBadRequestResponse({ description: 'Inactive assignee or past due date' })
  create(@Body() dto: CreateTaskDto, @CurrentUser() user: AuthUser): Promise<TaskResponseDto> {
    return this.tasks.create(dto, user);
  }

  @Get(':id')
  @Auth(...ALL_ROLES)
  @ApiOkResponse({ type: TaskResponseDto })
  @ApiNotFoundResponse()
  get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<TaskResponseDto> {
    return this.tasks.get(id, user);
  }

  @Patch(':id')
  @Auth(...MANAGE_ROLES)
  @ApiOperation({ summary: 'Edit task details (status changes use PATCH /tasks/:id/status)' })
  @ApiOkResponse({ type: TaskResponseDto })
  @ApiNotFoundResponse()
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
  ): Promise<TaskResponseDto> {
    return this.tasks.update(id, dto);
  }

  @Patch(':id/status')
  @Auth(...ALL_ROLES)
  @ApiOkResponse({ type: TaskResponseDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Transition not allowed for this role' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskStatusDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TaskResponseDto> {
    return this.tasks.updateStatus(id, dto, user);
  }

  @Get(':id/comments')
  @Auth(...ALL_ROLES)
  @ApiPaginatedResponse(TaskCommentResponseDto)
  @ApiNotFoundResponse()
  listComments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginationQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Paginated<TaskCommentResponseDto>> {
    return this.tasks.listComments(id, query, user);
  }

  @Post(':id/comments')
  @Auth(...ALL_ROLES)
  @ApiCreatedResponse({ type: TaskCommentResponseDto })
  @ApiNotFoundResponse()
  addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTaskCommentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TaskCommentResponseDto> {
    return this.tasks.addComment(id, dto, user);
  }
}
