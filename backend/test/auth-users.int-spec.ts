import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { execFile } from 'node:child_process';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp, setupSwagger } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const seed = (password: string) =>
  promisify(execFile)('npm', ['run', 'prisma:seed'], {
    env: { ...process.env, SEED_DEMO_PASSWORD: password },
  });
const demoPassword = 'integration-demo-password';
const publicKeys = ['active', 'createdAt', 'email', 'id', 'name', 'role', 'updatedAt'];
type Login = { accessToken: string; user: { id: string } };

describe('BE-02 auth and users (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  let admin: Login;
  let manager: Login;
  let worker: Login;

  const api = () => request(app.getHttpServer());
  const bearer = ({ accessToken }: Login) => ({ Authorization: `Bearer ${accessToken}` });
  const login = async (email: string, password = demoPassword): Promise<Login> => {
    const response = await api().post('/api/v1/auth/login').send({ email, password }).expect(200);
    return response.body as Login;
  };

  const createUser = (email: string, role: Role = Role.WORKER, name = 'Test account') =>
    api()
      .post('/api/v1/users')
      .set(bearer(admin))
      .send({ email, password: demoPassword, name, role });

  const clearDatabase = () =>
    prisma.$executeRaw`TRUNCATE "User", "Field", "CropType", "InventoryItem", "ProductionRecord", "Animal" CASCADE`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    setupSwagger(app);
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
    await clearDatabase();
    await seed(demoPassword);
    admin = await login('admin@farm.local');
    manager = await login('manager@farm.local');
    worker = await login('worker@farm.local');
  });

  afterAll(async () => {
    if (!app) return;
    try {
      if (prisma) await clearDatabase();
    } finally {
      await app.close();
    }
  });

  it('logs in a seeded user with normalized email, exposes only public fields, and leaves public routes open', async () => {
    const response = await api()
      .post('/api/v1/auth/login')
      .send({ email: '  ADMIN@FARM.LOCAL ', password: demoPassword })
      .expect(200);
    const result = response.body as Login;
    expect(Object.keys(result).sort()).toEqual(['accessToken', 'user']);
    expect(Object.keys(result.user).sort()).toEqual(publicKeys);
    expect(result.user).toMatchObject({
      id: admin.user.id,
      name: 'Demo Admin',
      email: 'admin@farm.local',
      role: Role.ADMIN,
      active: true,
    });
    const payload = await jwt.verifyAsync<Record<string, unknown>>(result.accessToken);
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'role', 'sub']);
    expect(payload).toMatchObject({ sub: admin.user.id, role: Role.ADMIN });
    await api().get('/health').expect(200);
    await api().get('/docs').expect(200);
    const docs = await api().get('/docs-json').expect(200);
    expect(Object.keys((docs.body as { paths: Record<string, unknown> }).paths)).toEqual(
      expect.arrayContaining(['/api/v1/auth/login', '/api/v1/auth/me', '/api/v1/users/assignable']),
    );
    await api().post('/api/v1/auth/register').expect(404);
  });

  it('returns 401 for wrong credentials, expired tokens, and tokens for missing users', async () => {
    for (const email of ['worker@farm.local', 'unknown@test.local']) {
      await api()
        .post('/api/v1/auth/login')
        .send({ email, password: 'wrong-password' })
        .expect(401);
    }
    const expired = await jwt.signAsync(
      { sub: worker.user.id, role: Role.WORKER },
      { expiresIn: -1 },
    );
    const missing = await jwt.signAsync({ sub: randomUUID(), role: Role.ADMIN });
    for (const accessToken of [expired, missing]) {
      await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`).expect(401);
    }
    await api().get('/api/v1/auth/me').expect(401);
    await api().post('/api/v1/auth/login').send({ email: 'bad-email', password: '' }).expect(400);
  });

  it('preserves seed passwords and upgrades a legacy scrypt hash only after a successful login', async () => {
    const salt = randomBytes(16).toString('hex');
    const legacyHash = `scrypt:${salt}:${scryptSync(demoPassword, salt, 64).toString('hex')}`;
    const where = { id: worker.user.id };
    const select = { id: true, passwordHash: true };
    const seeded = await prisma.user.findUniqueOrThrow({ where, select });
    expect(seeded.passwordHash.startsWith('$argon2id$')).toBe(true);
    await prisma.user.update({ where, data: { passwordHash: legacyHash } });

    await seed('different-seed-password');
    expect(
      (await prisma.user.findUniqueOrThrow({ where, select })).passwordHash === legacyHash,
    ).toBe(true);
    await api()
      .post('/api/v1/auth/login')
      .send({ email: 'worker@farm.local', password: 'different-seed-password' })
      .expect(401);
    expect(
      (await prisma.user.findUniqueOrThrow({ where, select })).passwordHash === legacyHash,
    ).toBe(true);

    const upgraded = await login('worker@farm.local');
    expect(upgraded.user.id).toBe(seeded.id);
    const upgradedHash = (await prisma.user.findUniqueOrThrow({ where, select })).passwordHash;
    expect(upgradedHash.startsWith('$argon2id$')).toBe(true);
    await login('worker@farm.local');
    await seed('different-seed-password');
    expect(
      (await prisma.user.findUniqueOrThrow({ where, select })).passwordHash === upgradedHash,
    ).toBe(true);
  });

  it('allows all three roles to see their own profile and restricts user administration to ADMIN', async () => {
    for (const [principal, role] of [
      [admin, Role.ADMIN],
      [manager, Role.MANAGER],
      [worker, Role.WORKER],
    ] as const) {
      const response = await api().get('/api/v1/auth/me').set(bearer(principal)).expect(200);
      expect(response.body).toMatchObject({ id: principal.user.id, role, active: true });
      expect(Object.keys(response.body as object).sort()).toEqual(publicKeys);
    }
    for (const principal of [manager, worker]) {
      await api().get('/api/v1/users').set(bearer(principal)).expect(403);
      await api().post('/api/v1/users').set(bearer(principal)).send({}).expect(403);
      await api().get(`/api/v1/users/${worker.user.id}`).set(bearer(principal)).expect(403);
      await api()
        .patch(`/api/v1/users/${worker.user.id}`)
        .set(bearer(principal))
        .send({ active: false })
        .expect(403);
    }
    await api().get('/api/v1/users').set(bearer(admin)).expect(200);
  });

  it('creates, reads, and edits a user with normalized email and validates payloads and IDs', async () => {
    const created = await createUser('  Create-Me@TEST.LOCAL  ').expect(201);
    const { id } = created.body as { id: string };
    const path = `/api/v1/users/${id}`;
    expect(Object.keys(created.body as object).sort()).toEqual(publicKeys);
    expect(created.body).toMatchObject({
      name: 'Test account',
      email: 'create-me@test.local',
      active: true,
      role: Role.WORKER,
    });
    await api().get(path).set(bearer(admin)).expect(200);
    const updated = await api()
      .patch(path)
      .set(bearer(admin))
      .send({
        email: '  EDIT-ME@TEST.LOCAL ',
        name: ' Edited account ',
        role: Role.MANAGER,
        password: 'replacement-password',
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      name: 'Edited account',
      email: 'edit-me@test.local',
      role: Role.MANAGER,
    });
    expect(Object.keys(updated.body as object).sort()).toEqual(publicKeys);
    await api()
      .post('/api/v1/auth/login')
      .send({ email: 'edit-me@test.local', password: demoPassword })
      .expect(401);
    await login('edit-me@test.local', 'replacement-password');
    await api().patch(path).set(bearer(admin)).send({ email: '  WORKER@FARM.LOCAL  ' }).expect(409);
    await api().patch(path).set(bearer(admin)).send({ active: null }).expect(400);
    await api().patch(path).set(bearer(admin)).send({ passwordHash: 'not-accepted' }).expect(400);
    await createUser('invalid-email').expect(400);
    await api().get('/api/v1/users/not-a-uuid').set(bearer(admin)).expect(400);
    const missing = `/api/v1/users/${randomUUID()}`;
    await api().get(missing).set(bearer(admin)).expect(404);
    await api().patch(missing).set(bearer(admin)).send({ active: false }).expect(404);
  });

  it('returns 409 for racing creates and updates of the same normalized email', async () => {
    const creates = await Promise.all([
      createUser(' Duplicate@TEST.LOCAL '),
      createUser('duplicate@test.local'),
    ]);
    expect(creates.map(({ status }) => status).sort()).toEqual([201, 409]);

    const first = await createUser('first@test.local').expect(201);
    const second = await createUser('second@test.local').expect(201);
    const updates = await Promise.all(
      [first, second].map(({ body }, index) =>
        api()
          .patch(`/api/v1/users/${(body as { id: string }).id}`)
          .set(bearer(admin))
          .send({
            email: index === 0 ? ' Update-Duplicate@TEST.LOCAL ' : 'update-duplicate@test.local',
          }),
      ),
    );
    expect(updates.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it('lists only active assignees using the compact shape, search, pagination, and correct permissions', async () => {
    const alpha = await createUser(
      'assignee-alpha@test.local',
      Role.WORKER,
      'Assignable Alpha',
    ).expect(201);
    const beta = await createUser(
      'assignee-beta@test.local',
      Role.MANAGER,
      'Assignable Beta',
    ).expect(201);
    const inactive = await createUser(
      'assignee-inactive@test.local',
      Role.WORKER,
      'Assignable Inactive',
    ).expect(201);
    await api()
      .patch(`/api/v1/users/${(inactive.body as { id: string }).id}`)
      .set(bearer(admin))
      .send({ active: false })
      .expect(200);
    const path = '/api/v1/users/assignable';
    const result = await api()
      .get(path)
      .query({ search: ' aSSIGNABLE ' })
      .set(bearer(manager))
      .expect(200);
    expect(result.body).toEqual({
      items: [
        { id: (alpha.body as { id: string }).id, name: 'Assignable Alpha', role: Role.WORKER },
        { id: (beta.body as { id: string }).id, name: 'Assignable Beta', role: Role.MANAGER },
      ],
      total: 2,
      page: 1,
      limit: 20,
    });
    const page = await api()
      .get(path)
      .query({ search: 'Assignable', page: 2, limit: 1 })
      .set(bearer(admin))
      .expect(200);
    expect(page.body).toEqual({
      items: [
        { id: (beta.body as { id: string }).id, name: 'Assignable Beta', role: Role.MANAGER },
      ],
      total: 2,
      page: 2,
      limit: 1,
    });
    await api().get(path).query({ limit: 101 }).set(bearer(admin)).expect(400);
    await api().get(path).set(bearer(worker)).expect(403);
  });

  it('invalidates an issued token on deactivation and on demotion drops its old permissions', async () => {
    await createUser('deactivate@test.local').expect(201);
    const inactive = await login('deactivate@test.local');
    await api()
      .patch(`/api/v1/users/${inactive.user.id}`)
      .set(bearer(admin))
      .send({ active: false })
      .expect(200);
    await api().get('/api/v1/auth/me').set(bearer(inactive)).expect(401);
    await api()
      .post('/api/v1/auth/login')
      .send({ email: 'deactivate@test.local', password: demoPassword })
      .expect(401);

    await createUser('demote@test.local', Role.ADMIN).expect(201);
    const demoted = await login('demote@test.local');
    await api().get('/api/v1/users').set(bearer(demoted)).expect(200);
    await api()
      .patch(`/api/v1/users/${demoted.user.id}`)
      .set(bearer(admin))
      .send({ role: Role.WORKER })
      .expect(200);
    await api().get('/api/v1/users').set(bearer(demoted)).expect(403);
    await api().get('/api/v1/users/assignable').set(bearer(demoted)).expect(403);
    const profile = await api().get('/api/v1/auth/me').set(bearer(demoted)).expect(200);
    expect(profile.body).toMatchObject({ id: demoted.user.id, role: Role.WORKER });
  });

  it('prevents both deactivation and demotion of the sole active ADMIN', async () => {
    const path = `/api/v1/users/${admin.user.id}`;
    await api().patch(path).set(bearer(admin)).send({ active: false }).expect(409);
    await api().patch(path).set(bearer(admin)).send({ role: Role.MANAGER }).expect(409);
    await api().get('/api/v1/users').set(bearer(admin)).expect(200);
  });

  it('preserves one active ADMIN when separate admins concurrently deactivate and demote themselves', async () => {
    await createUser('second-admin@test.local', Role.ADMIN).expect(201);
    const secondAdmin = await login('second-admin@test.local');

    const { updates } = await prisma.$transaction(async (gate) => {
      // Let both guards read the accounts, then hold writes until both requests are waiting.
      await gate.$executeRaw`LOCK TABLE "User" IN SHARE MODE`;
      const updates = Promise.all([
        api().patch(`/api/v1/users/${admin.user.id}`).set(bearer(admin)).send({ active: false }),
        api()
          .patch(`/api/v1/users/${secondAdmin.user.id}`)
          .set(bearer(secondAdmin))
          .send({ role: Role.WORKER }),
      ]);
      for (let attempt = 0; attempt < 100; attempt++) {
        const [{ waiting }] = await gate.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_locks
          WHERE relation = '"User"'::regclass AND NOT granted
            AND mode IN ('RowExclusiveLock', 'ShareRowExclusiveLock')
        `;
        if (waiting === 2) return { updates };
        await delay(20);
      }
      throw new Error('Both admin updates did not reach PostgreSQL concurrently');
    });

    expect((await updates).map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await prisma.user.count({ where: { role: Role.ADMIN, isActive: true } })).toBe(1);
  });
});
