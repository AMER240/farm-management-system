import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';
/** Restricts a route (or a whole controller) to the given roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Convenience role sets used across modules. */
export const MANAGE_ROLES: Role[] = [Role.ADMIN, Role.MANAGER];
export const ALL_ROLES: Role[] = [Role.ADMIN, Role.MANAGER, Role.WORKER];
