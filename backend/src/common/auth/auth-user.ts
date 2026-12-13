import { Role } from '@prisma/client';

/** Authenticated principal attached to the request by JwtAuthGuard. */
export interface AuthUser {
  id: string;
  role: Role;
}

/** JWT payload contract shared by token issuers and consumers. */
export interface JwtPayload {
  sub: string;
  role: Role;
}

export const isManagerRole = (role: Role): boolean => role === Role.ADMIN || role === Role.MANAGER;
