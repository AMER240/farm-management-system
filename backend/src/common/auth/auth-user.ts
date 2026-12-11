import { Role } from '@prisma/client';

/** Authenticated principal attached to the request by JwtAuthGuard. */
export interface AuthUser {
  id: string;
  role: Role;
}

/** JWT payload contract shared with BE-02 (auth). */
export interface JwtPayload {
  sub: string;
  role: Role;
  email?: string;
}

export const isManagerRole = (role: Role): boolean => role === Role.ADMIN || role === Role.MANAGER;
