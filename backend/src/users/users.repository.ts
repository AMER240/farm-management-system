import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assignableUserSelect, userProfileSelect } from './users.mapper';

type UserUpdate = Partial<Pick<User, 'email' | 'fullName' | 'passwordHash' | 'role' | 'isActive'>>;

const userOrder = [
  { fullName: 'asc' },
  { id: 'asc' },
] satisfies Prisma.UserOrderByWithRelationInput[];
const activeAdmin = { role: Role.ADMIN, isActive: true };

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(where: Prisma.UserWhereInput, page: { skip: number; take: number }) {
    return this.prisma.$transaction([
      this.prisma.user.findMany({ ...page, where, orderBy: userOrder, select: userProfileSelect }),
      this.prisma.user.count({ where }),
    ]);
  }

  listAssignable(where: Prisma.UserWhereInput, page: { skip: number; take: number }) {
    return this.prisma.$transaction([
      this.prisma.user.findMany({
        ...page,
        where,
        orderBy: userOrder,
        select: assignableUserSelect,
      }),
      this.prisma.user.count({ where }),
    ]);
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id }, select: userProfileSelect });
  }

  create(data: Prisma.UserCreateInput) {
    return this.prisma.user.create({ data, select: userProfileSelect });
  }

  update(id: string, data: UserUpdate) {
    return this.prisma.$transaction(
      async (tx) => {
        // Serialize writes before reading the admin set, even for updates to different rows.
        await tx.$executeRaw`LOCK TABLE "User" IN SHARE ROW EXCLUSIVE MODE`;
        const user = await tx.user.findUnique({ where: { id }, select: userProfileSelect });
        if (!user) throw new NotFoundException('User not found');

        const removesActiveAdmin =
          user.isActive &&
          user.role === Role.ADMIN &&
          (data.isActive === false || (data.role !== undefined && data.role !== Role.ADMIN));
        if (removesActiveAdmin && (await tx.user.count({ where: activeAdmin })) <= 1) {
          throw new ConflictException('At least one active ADMIN is required');
        }

        return tx.user.update({ where: { id }, data, select: userProfileSelect });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
