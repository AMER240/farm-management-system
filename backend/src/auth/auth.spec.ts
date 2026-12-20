import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { scryptSync } from 'node:crypto';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { IS_PUBLIC_KEY } from '../common/auth/public.decorator';
import { ROLES_KEY } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto, UpdateUserDto, UserCredentialsDto } from '../users/dto/user.dto';
import { AuthService } from './auth.service';
import { hashPassword, isLegacyPasswordHash, verifyPassword } from './password';

const USER_ID = '11111111-1111-4111-8111-111111111111';

function httpContext(request: object, metadata: Record<string, unknown> = {}) {
  const reflector = {
    getAllAndOverride: (key: string) => metadata[key],
  } as unknown as Reflector;
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { reflector, context };
}

function legacyHash(password: string): string {
  const salt = 'a'.repeat(32);
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

describe('password hashing', () => {
  it('hashes with Argon2id and verifies only the right password', async () => {
    const stored = await hashPassword('correct horse');
    expect(stored.startsWith('$argon2id$')).toBe(true);
    await expect(verifyPassword(stored, 'correct horse')).resolves.toBe(true);
    await expect(verifyPassword(stored, 'wrong horse')).resolves.toBe(false);
  });

  it('verifies legacy scrypt hashes and flags them for upgrade', async () => {
    const stored = legacyHash('old-password');
    expect(isLegacyPasswordHash(stored)).toBe(true);
    await expect(verifyPassword(stored, 'old-password')).resolves.toBe(true);
    await expect(verifyPassword(stored, 'other')).resolves.toBe(false);
  });

  it('rejects unknown or malformed hash formats', async () => {
    await expect(verifyPassword('plain-text', 'plain-text')).resolves.toBe(false);
    await expect(verifyPassword('$argon2id$broken', 'x')).resolves.toBe(false);
  });
});

describe('RolesGuard', () => {
  const run = (role: Role | undefined, roles?: Role[], isPublic = false) => {
    const { reflector, context } = httpContext(role ? { user: { id: USER_ID, role } } : {}, {
      [ROLES_KEY]: roles,
      [IS_PUBLIC_KEY]: isPublic,
    });
    return () => new RolesGuard(reflector).canActivate(context);
  };

  it('allows any authenticated user when no roles are required', () => {
    expect(run(Role.WORKER)()).toBe(true);
  });

  it('allows a listed role and forbids others', () => {
    expect(run(Role.ADMIN, [Role.ADMIN])()).toBe(true);
    expect(run(Role.MANAGER, [Role.ADMIN])).toThrow(ForbiddenException);
    expect(run(Role.WORKER, [Role.ADMIN, Role.MANAGER])).toThrow(ForbiddenException);
  });

  it('skips public routes and forbids a missing user on role-restricted routes', () => {
    expect(run(undefined, [Role.ADMIN], true)()).toBe(true);
    expect(run(undefined, [Role.ADMIN])).toThrow(ForbiddenException);
  });
});

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({ secret: 'unit-test-secret' });
  const findUnique = jest.fn();
  const prisma = { user: { findUnique } } as unknown as PrismaService;

  const run = async (authorization?: string, isPublic = false) => {
    const request: { headers: { authorization?: string }; user?: unknown } = {
      headers: { authorization },
    };
    const { reflector, context } = httpContext(request, { [IS_PUBLIC_KEY]: isPublic });
    const result = await new JwtAuthGuard(jwt, reflector, prisma).canActivate(context);
    return { result, request };
  };

  beforeEach(() => findUnique.mockReset());

  it('lets public routes through without a token', async () => {
    await expect(run(undefined, true)).resolves.toMatchObject({ result: true });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects missing, malformed, and forged tokens', async () => {
    await expect(run()).rejects.toThrow(UnauthorizedException);
    await expect(run('Basic abc')).rejects.toThrow(UnauthorizedException);
    const forged = await new JwtService({ secret: 'other' }).signAsync({
      sub: USER_ID,
      role: Role.ADMIN,
    });
    await expect(run(`Bearer ${forged}`)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects tokens with an invalid payload', async () => {
    const token = await jwt.signAsync({ sub: 'not-a-uuid', role: Role.ADMIN });
    await expect(run(`Bearer ${token}`)).rejects.toThrow('Invalid token payload');
  });

  it('rejects inactive or deleted accounts even with a valid token', async () => {
    findUnique.mockResolvedValue(null);
    const token = await jwt.signAsync({ sub: USER_ID, role: Role.ADMIN });
    await expect(run(`Bearer ${token}`)).rejects.toThrow('Invalid or inactive account');
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: USER_ID, isActive: true } }),
    );
  });

  it('attaches the current database role, not the role in the token', async () => {
    findUnique.mockResolvedValue({ id: USER_ID, role: Role.WORKER });
    const token = await jwt.signAsync({ sub: USER_ID, role: Role.ADMIN });
    const { request } = await run(`Bearer ${token}`);
    expect(request.user).toEqual({ id: USER_ID, role: Role.WORKER });
  });
});

describe('AuthService.login', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const findUnique = jest.fn();
  const updateMany = jest.fn();
  const prisma = { user: { findUnique, updateMany } } as unknown as PrismaService;
  const jwt = new JwtService({ secret: 'unit-test-secret' });
  const service = new AuthService(prisma, jwt);
  let stored: string;

  const user = (overrides: object = {}) => ({
    id: USER_ID,
    fullName: 'Demo Admin',
    email: 'admin@farm.local',
    role: Role.ADMIN,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    passwordHash: stored,
    ...overrides,
  });

  beforeAll(async () => {
    stored = await hashPassword('demo-password');
  });
  beforeEach(() => {
    findUnique.mockReset();
    updateMany.mockReset();
  });

  it('returns a token and a profile without the password hash', async () => {
    findUnique.mockResolvedValue(user());
    const result = await service.login({ email: 'admin@farm.local', password: 'demo-password' });
    expect(result.user).toEqual({
      id: USER_ID,
      name: 'Demo Admin',
      email: 'admin@farm.local',
      role: Role.ADMIN,
      active: true,
      createdAt: now,
      updatedAt: now,
    });
    expect(JSON.stringify(result)).not.toContain('argon2');
    await expect(jwt.verifyAsync(result.accessToken)).resolves.toMatchObject({
      sub: USER_ID,
      role: Role.ADMIN,
    });
  });

  it.each([
    ['an unknown email', null, 'demo-password'],
    ['a wrong password', 'active', 'wrong-password'],
    ['an inactive account', 'inactive', 'demo-password'],
  ])('rejects %s with the same 401', async (_case, state, password) => {
    findUnique.mockResolvedValue(state === null ? null : user({ isActive: state === 'active' }));
    await expect(service.login({ email: 'admin@farm.local', password })).rejects.toThrow(
      new UnauthorizedException('Invalid email or password'),
    );
  });

  it('upgrades a legacy hash after a successful login', async () => {
    const legacy = legacyHash('demo-password');
    findUnique.mockResolvedValueOnce(user({ passwordHash: legacy }));
    updateMany.mockImplementation(({ data }: { data: { passwordHash: string } }) => {
      findUnique.mockResolvedValueOnce(user({ passwordHash: data.passwordHash }));
      return { count: 1 };
    });
    await service.login({ email: 'admin@farm.local', password: 'demo-password' });
    const { data } = updateMany.mock.calls[0][0] as { data: { passwordHash: string } };
    expect(data.passwordHash.startsWith('$argon2id$')).toBe(true);
  });
});

describe('user DTO validation', () => {
  const errors = async (cls: new () => object, body: object) =>
    (await validate(plainToInstance(cls, body))).map((e) => e.property);

  const valid = {
    name: 'Demo Worker',
    email: 'worker@farm.local',
    password: 'long-enough',
    role: Role.WORKER,
  };

  it('normalizes email on login', () => {
    const dto = plainToInstance(UserCredentialsDto, {
      email: '  ADMIN@Farm.Local ',
      password: 'x',
    });
    expect(dto.email).toBe('admin@farm.local');
  });

  it('does not enforce the new-password minimum on login', async () => {
    await expect(errors(UserCredentialsDto, { email: 'a@b.co', password: 'x' })).resolves.toEqual(
      [],
    );
  });

  it('requires strong-enough passwords and valid fields on create', async () => {
    await expect(errors(CreateUserDto, { ...valid, password: 12345678 })).resolves.toEqual([
      'password',
    ]);
    await expect(errors(CreateUserDto, valid)).resolves.toEqual([]);
    await expect(errors(CreateUserDto, { ...valid, password: 'short' })).resolves.toEqual([
      'password',
    ]);
    await expect(errors(CreateUserDto, { ...valid, password: 'x'.repeat(129) })).resolves.toEqual([
      'password',
    ]);
    await expect(errors(CreateUserDto, { ...valid, role: 'OWNER' })).resolves.toEqual(['role']);
    await expect(errors(CreateUserDto, { ...valid, name: '   ' })).resolves.toEqual(['name']);
  });

  it('allows partial updates but still checks provided fields', async () => {
    await expect(errors(UpdateUserDto, { active: false })).resolves.toEqual([]);
    await expect(errors(UpdateUserDto, { password: 'short' })).resolves.toEqual(['password']);
    await expect(errors(UpdateUserDto, { active: null })).resolves.toEqual(['active']);
  });
});
