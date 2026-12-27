import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ALL_ROLES, Roles } from './roles.decorator';

/**
 * Declares who may call a route and documents it in Swagger, so the enforced
 * roles and the published contract cannot drift apart.
 *
 * It composes existing decorators and only attaches metadata: JwtAuthGuard and
 * RolesGuard, which are global, do the enforcement. A handler-level @Auth()
 * overrides the one on its controller. @Auth() without roles accepts any active user.
 */
export const Auth = (...roles: Role[]) => {
  const openToEveryRole = roles.length === 0 || ALL_ROLES.every((role) => roles.includes(role));
  return applyDecorators(
    Roles(...roles),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Missing, invalid or expired bearer token' }),
    ...(openToEveryRole
      ? []
      : [ApiForbiddenResponse({ description: `Requires role ${roles.join(' or ')}` })]),
  );
};
