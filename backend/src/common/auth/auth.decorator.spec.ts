import { Controller, ExecutionContext, ForbiddenException, Get } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { Auth } from './auth.decorator';
import { ALL_ROLES, MANAGE_ROLES } from './roles.decorator';
import { RolesGuard } from './roles.guard';

@Auth(Role.ADMIN)
@Controller()
class ExampleController {
  @Get('admin')
  adminOnly(): void {}

  @Get('managers')
  @Auth(...MANAGE_ROLES)
  managers(): void {}

  @Get('everyone')
  @Auth(...ALL_ROLES)
  everyone(): void {}

  @Get('any')
  @Auth()
  anyActiveUser(): void {}
}

@Controller()
class OpenController {
  @Get('open')
  @Auth(...ALL_ROLES)
  open(): void {}
}

const guard = new RolesGuard(new Reflector());
const canCall = (handler: keyof ExampleController, role: Role) =>
  guard.canActivate({
    getHandler: () => ExampleController.prototype[handler],
    getClass: () => ExampleController,
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u', role } }) }),
  } as unknown as ExecutionContext);

describe('@Auth', () => {
  it('is enforced by RolesGuard, with the handler overriding the controller', () => {
    expect(canCall('adminOnly', Role.ADMIN)).toBe(true);
    expect(() => canCall('adminOnly', Role.MANAGER)).toThrow(ForbiddenException);
    expect(canCall('managers', Role.MANAGER)).toBe(true);
    expect(() => canCall('managers', Role.WORKER)).toThrow(ForbiddenException);
    expect(canCall('everyone', Role.WORKER)).toBe(true);
    expect(canCall('anyActiveUser', Role.WORKER)).toBe(true);
  });

  it('documents the bearer token, 401 and, for restricted routes only, 403', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ExampleController],
    }).compile();
    const { paths } = SwaggerModule.createDocument(
      moduleRef.createNestApplication(),
      new DocumentBuilder().addBearerAuth().build(),
    );
    expect(paths['/admin'].get).toMatchObject({
      security: [{ bearer: [] }],
      responses: { 401: {}, 403: { description: 'Requires role ADMIN' } },
    });
    expect(paths['/managers'].get?.responses['403']).toMatchObject({
      description: 'Requires role ADMIN or MANAGER',
    });
  });

  it('does not document a 403 on a route open to every role', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [OpenController],
    }).compile();
    const { paths } = SwaggerModule.createDocument(
      moduleRef.createNestApplication(),
      new DocumentBuilder().addBearerAuth().build(),
    );
    expect(paths['/open'].get?.responses).toHaveProperty('401');
    expect(paths['/open'].get?.responses).not.toHaveProperty('403');
  });
});
