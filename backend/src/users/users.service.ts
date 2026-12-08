import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { hashPassword } from '../auth/password';
import { isUniqueViolation } from '../common/errors/prisma-errors';
import { paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { CreateUserDto, ListUsersQueryDto, UpdateUserDto } from './dto/user.dto';
import { toAssignableUser, toUserResponse } from './users.mapper';
import { UsersRepository } from './users.repository';

function rethrowUserWrite(error: unknown): never {
  if (isUniqueViolation(error)) throw new ConflictException('Email is already in use');
  if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
  throw new InternalServerErrorException('Unable to save user');
}

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async list(query: ListUsersQueryDto) {
    const where: Prisma.UserWhereInput = query.search
      ? {
          OR: [
            { fullName: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [rows, total] = await this.users.list(where, toSkipTake(query));
    return paginated(rows.map(toUserResponse), total, query);
  }

  async listAssignable(query: ListUsersQueryDto) {
    const where: Prisma.UserWhereInput = {
      isActive: true,
      fullName: query.search ? { contains: query.search, mode: 'insensitive' } : undefined,
    };
    const [rows, total] = await this.users.listAssignable(where, toSkipTake(query));
    return paginated(rows.map(toAssignableUser), total, query);
  }

  async get(id: string) {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return toUserResponse(user);
  }

  async create(dto: CreateUserDto) {
    try {
      const user = await this.users.create({
        email: dto.email,
        fullName: dto.name,
        passwordHash: await hashPassword(dto.password),
        role: dto.role,
        isActive: dto.active,
      });
      return toUserResponse(user);
    } catch (error) {
      rethrowUserWrite(error);
    }
  }

  async update(id: string, dto: UpdateUserDto) {
    try {
      const user = await this.users.update(id, {
        email: dto.email,
        fullName: dto.name,
        passwordHash: dto.password === undefined ? undefined : await hashPassword(dto.password),
        role: dto.role,
        isActive: dto.active,
      });
      return toUserResponse(user);
    } catch (error) {
      rethrowUserWrite(error);
    }
  }
}
