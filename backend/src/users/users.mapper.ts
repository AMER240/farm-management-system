import { Prisma } from '@prisma/client';
import { AssignableUserDto, UserResponseDto } from './dto/user.dto';

export const assignableUserSelect = {
  id: true,
  fullName: true,
  role: true,
} satisfies Prisma.UserSelect;

export const userProfileSelect = {
  ...assignableUserSelect,
  email: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

type AssignableUser = Prisma.UserGetPayload<{ select: typeof assignableUserSelect }>;
export type UserProfile = Prisma.UserGetPayload<{ select: typeof userProfileSelect }>;

export const toAssignableUser = (user: AssignableUser): AssignableUserDto => ({
  id: user.id,
  name: user.fullName,
  role: user.role,
});

export const toUserResponse = (user: UserProfile): UserResponseDto => ({
  ...toAssignableUser(user),
  email: user.email,
  active: user.isActive,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});
