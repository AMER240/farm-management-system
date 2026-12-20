/**
 * BE-09 release checks: the critical workflows across all modules, driven through the HTTP API
 * with real logins, plus the security rules every response must follow.
 *
 * Truncates application tables. See the backend README for TEST_DATABASE_URL.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getOptionsToken } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp, setupSwagger } from '../src/app.setup';
import { hashPassword } from '../src/auth/password';
import { PrismaService } from '../src/prisma/prisma.service';

const PASSWORD = 'Workflow-Pass-1';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - n)));
};

type Who = 'admin' | 'manager' | 'worker' | 'worker2';

/** Every key name found anywhere in a JSON value. */
function keysOf(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keysOf(v, into));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      into.add(k);
      keysOf(v, into);
    }
  }
  return into;
}

describe('Critical workflows and security (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tokens = {} as Record<Who, string>;
  const ids = {} as Record<Who, string>;
  /** Every response seen by the suite, checked for leaks and error shape at the end. */
  const seen: request.Response[] = [];

  const track = <T extends request.Response>(res: T): T => {
    seen.push(res);
    return res;
  };
  const call = (
    method: 'get' | 'post' | 'patch' | 'delete',
    url: string,
    who?: Who,
    body?: object,
  ) => {
    let req = request(app.getHttpServer())[method](url);
    if (who) req = req.set('Authorization', `Bearer ${tokens[who]}`);
    return (body ? req.send(body) : req).then(track);
  };

  async function truncateAll(): Promise<void> {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "ProductionRecord","HealthRecord","Animal","TaskComment","Task","StockMovement","InventoryItem","Harvest","Planting","CropType","Field","User" CASCADE',
    );
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, ['http://localhost:3001']);
    setupSwagger(app);
    await app.init();
    prisma = app.get(PrismaService);
    await truncateAll();

    const passwordHash = await hashPassword(PASSWORD);
    const roles: [Who, Role][] = [
      ['admin', Role.ADMIN],
      ['manager', Role.MANAGER],
      ['worker', Role.WORKER],
      ['worker2', Role.WORKER],
    ];
    for (const [who, role] of roles) {
      const user = await prisma.user.create({
        data: { email: `${who}@flow.test`, fullName: `Flow ${who}`, role, passwordHash },
      });
      ids[who] = user.id;
    }
    // Real logins (Argon2 verification + JWT), counted against the login rate limit.
    for (const who of ['admin', 'manager', 'worker', 'worker2'] as const) {
      const res = await call('post', '/api/v1/auth/login', undefined, {
        email: `${who}@flow.test`,
        password: PASSWORD,
      });
      expect(res.status).toBe(200);
      tokens[who] = res.body.accessToken;
    }
  });

  afterAll(async () => {
    if (!app) return;
    await truncateAll();
    await app.close();
  });

  it('logs in, rejects bad credentials and enforces roles', async () => {
    expect((await call('get', '/api/v1/auth/me', 'worker')).body).toMatchObject({
      email: 'worker@flow.test',
      role: 'WORKER',
    });
    expect((await call('get', '/api/v1/animals')).status).toBe(401);
    const bad = await call('post', '/api/v1/auth/login', undefined, {
      email: 'admin@flow.test',
      password: 'Wrong-Pass-1',
    });
    expect(bad.status).toBe(401);
    expect((await call('get', '/api/v1/users', 'manager')).status).toBe(403);
    expect((await call('get', '/api/v1/users', 'admin')).status).toBe(200);
    expect(
      (
        await call('post', '/api/v1/animals', 'worker', {
          tagNumber: 'W-1',
          type: 'COW',
          gender: 'FEMALE',
          birthDate: '2024-01-01',
        })
      ).status,
    ).toBe(403);
  });

  it('records animal health and production and reports the totals', async () => {
    const cow = await call('post', '/api/v1/animals', 'manager', {
      tagNumber: 'flow-01',
      name: 'Papatya',
      type: 'COW',
      gender: 'FEMALE',
      birthDate: '2022-04-01',
    });
    expect(cow.status).toBe(201);
    expect(cow.body.tagNumber).toBe('FLOW-01');

    const health = await call('post', `/api/v1/animals/${cow.body.id}/health-records`, 'manager', {
      diagnosis: 'Mastitis',
      treatment: 'Antibiotics',
      recordDate: daysAgo(1),
    });
    expect(health.status).toBe(201);
    expect(
      (await call('get', `/api/v1/animals/${cow.body.id}/health-records`, 'worker')).body.total,
    ).toBe(1);

    const milk = `/api/v1/animals/${cow.body.id}/production-records`;
    for (const [quantity, day] of [
      ['12.5', 1],
      ['10.25', 0],
    ] as const) {
      const res = await call('post', milk, 'manager', {
        productType: 'MILK',
        quantity,
        recordDate: daysAgo(day),
      });
      expect(res.status).toBe(201);
      expect(res.body.unit).toBe('LITER');
    }
    expect(
      (
        await call('post', milk, 'manager', {
          productType: 'EGGS',
          quantity: '1',
          recordDate: daysAgo(0),
        })
      ).status,
    ).toBe(400);

    const summary = await call(
      'get',
      `/api/v1/reports/summary?from=${daysAgo(1)}&to=${daysAgo(0)}`,
      'manager',
    );
    expect(summary.status).toBe(200);
    expect(summary.body.animals.total).toBe(1);
    expect(summary.body.production.totals).toEqual([
      { product: 'MILK', unit: 'LITER', quantity: '22.75' },
    ]);

    // Selling archives the animal: no new production, the report still counts history.
    expect(
      (await call('patch', `/api/v1/animals/${cow.body.id}`, 'manager', { status: 'SOLD' })).status,
    ).toBe(200);
    expect(
      (
        await call('post', milk, 'manager', {
          productType: 'MILK',
          quantity: '1',
          recordDate: daysAgo(0),
        })
      ).status,
    ).toBe(409);
  });

  it('plants, harvests and reports crop totals', async () => {
    const field = await call('post', '/api/v1/fields', 'manager', {
      name: 'Flow Field',
      area: '4.5',
    });
    const crop = await call('post', '/api/v1/crop-types', 'manager', {
      name: 'Flow Barley',
      expectedGrowthDays: 90,
    });
    const planting = await call('post', '/api/v1/plantings', 'manager', {
      fieldId: field.body.id,
      cropTypeId: crop.body.id,
      plantingDate: daysAgo(20),
    });
    expect(planting.status).toBe(201);
    const second = await call('post', '/api/v1/plantings', 'manager', {
      fieldId: field.body.id,
      cropTypeId: crop.body.id,
      plantingDate: daysAgo(10),
    });
    expect(second.status).toBe(409);

    const harvest = await call(
      'post',
      `/api/v1/plantings/${planting.body.id}/harvests`,
      'manager',
      {
        quantity: '850.5',
        harvestDate: daysAgo(0),
      },
    );
    expect(harvest.status).toBe(201);
    const report = await call(
      'get',
      `/api/v1/reports/harvest?from=${daysAgo(0)}&to=${daysAgo(0)}`,
      'admin',
    );
    expect(report.body).toMatchObject({ unit: 'KG', total: '850.5' });
  });

  it('never lets concurrent stock withdrawals go negative', async () => {
    const item = await call('post', '/api/v1/inventory/items', 'manager', {
      name: 'Flow Feed',
      category: 'FEED',
      unit: 'KG',
      minQuantity: '2',
    });
    await call('post', '/api/v1/inventory/movements', 'manager', {
      itemId: item.body.id,
      type: 'IN',
      quantity: '10',
      reason: 'Delivery',
    });
    const outs = await Promise.all(
      Array.from({ length: 5 }, () =>
        call('post', '/api/v1/inventory/movements', 'manager', {
          itemId: item.body.id,
          type: 'OUT',
          quantity: '3',
          reason: 'Feeding',
        }),
      ),
    );
    expect(outs.map((r) => r.status).sort()).toEqual([201, 201, 201, 409, 409]);
    const after = await call('get', `/api/v1/inventory/items/${item.body.id}`, 'manager');
    expect(after.body.currentQuantity).toBe('1');
    expect(after.body.isLowStock).toBe(true);
  });

  it('keeps worker tasks private to their assignee', async () => {
    const task = await call('post', '/api/v1/tasks', 'manager', {
      title: 'Repair the fence',
      assignedToId: ids.worker,
      dueDate: daysAgo(-2),
    });
    expect(task.status).toBe(201);
    const url = `/api/v1/tasks/${task.body.id}`;
    expect((await call('get', url, 'worker2')).status).toBe(403);
    expect(
      (await call('patch', `${url}/status`, 'worker2', { status: 'IN_PROGRESS' })).status,
    ).toBe(403);
    expect((await call('patch', `${url}/status`, 'worker', { status: 'IN_PROGRESS' })).status).toBe(
      200,
    );
    const done = await call('patch', `${url}/status`, 'worker', { status: 'DONE' });
    expect(done.status).toBe(200);
    expect(done.body.completedAt).toEqual(expect.any(String));
    expect((await call('get', '/api/v1/tasks', 'worker2')).body.total).toBe(0);
  });
  it.each(['all', 'true'])(
    'excludes archived items from low stock (archived=%s)',
    async (filter) => {
      const url = '/api/v1/inventory/items';
      const item = await call('post', url, 'manager', {
        name: `Archived feed ${filter}`,
        category: 'FEED',
        unit: 'KG',
        minQuantity: '2',
      });
      const archived = await call('post', `${url}/${item.body.id}/archive`, 'manager');
      expect(archived.body.isLowStock).toBe(false);
      for (const low of [true, false]) {
        const list = await call('get', `${url}?archived=${filter}&lowStock=${low}`, 'manager');
        expect(list.body.items.some((row: { id: string }) => row.id === item.body.id)).toBe(!low);
      }
    },
  );

  it.each(['status', 'comments'])('rejects worker %s during reassignment', async (action) => {
    const { id } = await prisma.task.create({
      data: { title: 'Reassign', assignedToId: ids.worker, createdById: ids.manager },
    });
    const url = `/api/v1/tasks/${id}/${action}`;
    let pending: Promise<request.Response>;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Task" WHERE id = ${id}::uuid FOR UPDATE`;
      await tx.task.update({ where: { id }, data: { assignedToId: ids.worker2 } });
      pending =
        action === 'status'
          ? call('patch', url, 'worker', { status: 'IN_PROGRESS' })
          : call('post', url, 'worker', { content: 'Former owner' });
      // Commit only once the competing HTTP request is waiting on this transaction.
      for (let i = 0; i < 150; i++) {
        const blocked = await tx.$queryRaw`
          SELECT pid FROM pg_stat_activity WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid))`;
        if (Array.isArray(blocked) && blocked.length) return;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      throw new Error('Worker request did not reach the task lock');
    });
    const response = await pending!;
    expect(
      await prisma.task.findUnique({ where: { id }, include: { comments: true } }),
    ).toMatchObject({ assignedToId: ids.worker2, status: 'TODO', comments: [] });
    expect(response.status).toBe(403);
  });

  it('uses the standard error shape for 400/401/403/404/409', async () => {
    const results = await Promise.all([
      call('get', '/api/v1/animals/not-a-uuid', 'manager'),
      call('get', '/api/v1/animals?limit=101', 'manager'),
      call('post', '/api/v1/fields', 'manager', { name: 'X', area: '1', extra: true }),
      call('get', '/api/v1/fields'),
      call('get', '/api/v1/reports/summary', 'worker'),
      call('get', '/api/v1/animals/00000000-0000-4000-8000-000000000000', 'manager'),
      call('post', '/api/v1/fields', 'manager', { name: 'Flow Field', area: '1' }),
    ]);
    expect(results.map((r) => r.status)).toEqual([400, 400, 400, 401, 403, 404, 409]);
  });

  it('sends security headers and honours the CORS allowlist', async () => {
    const res = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'http://localhost:3001');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'self'");
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3001');
    const other = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('checks OpenAPI operation prefixes, success responses and bearer metadata', async () => {
    const doc = (await request(app.getHttpServer()).get('/docs-json').expect(200)).body as {
      paths: Record<
        string,
        Record<string, { security?: Record<string, string[]>[]; responses: object }>
      >;
    };
    expect(Object.keys(doc.paths).length).toBeGreaterThan(0);
    const publicOps = new Set(['post /api/v1/auth/login', 'get /health']);
    const problems: string[] = [];
    for (const [path, ops] of Object.entries(doc.paths)) {
      if (path !== '/health' && !path.startsWith('/api/v1/')) problems.push(`${path}: prefix`);
      for (const [method, op] of Object.entries(ops)) {
        const key = `${method} ${path}`;
        if (!Object.keys(op.responses).some((code) => code.startsWith('2'))) {
          problems.push(`${key}: no 2xx response`);
        }
        if (!publicOps.has(key) && !op.security?.some((rule) => Array.isArray(rule.bearer))) {
          problems.push(`${key}: no bearer security`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it.each([
    { mode: 'direct', trust: false as const, separate: false },
    { mode: 'untrusted peer', trust: ['192.0.2.10'], separate: false },
    { mode: 'trusted loopback proxy', trust: ['loopback'], separate: true },
    { mode: 'one proxy hop', trust: 1, separate: true },
  ])('applies the login limit per client in $mode mode', async ({ trust, separate }) => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getOptionsToken())
      .useValue([{ ttl: 60_000, limit: 1 }])
      .compile();
    const proxied = moduleRef.createNestApplication();
    configureApp(proxied, [], trust);
    await proxied.init();
    try {
      const login = (clientIp: string) =>
        request(proxied.getHttpServer())
          .post('/api/v1/auth/login')
          .set('X-Forwarded-For', clientIp)
          .send({ email: 'admin@flow.test', password: PASSWORD })
          .then(track);
      expect((await login('198.51.100.1')).status).toBe(200);
      expect((await login('198.51.100.2')).status).toBe(separate ? 200 : 429);
      const limited = await login('198.51.100.1');
      expect(limited.status).toBe(429);
      expect(limited.headers['retry-after']).toBeDefined();
    } finally {
      await proxied.close();
    }
  });

  it('never returns password hashes and keeps one error shape (all responses above)', () => {
    const forbidden = ['password', 'passwordHash'];
    for (const res of seen) {
      const leaked = forbidden.filter((k) => keysOf(res.body).has(k));
      expect({ url: res.request.url, leaked }).toEqual({ url: res.request.url, leaked: [] });
      if (res.status >= 400) {
        expect(res.body).toEqual({
          statusCode: res.status,
          message: expect.anything(),
          error: expect.any(String),
        });
      }
    }
    expect(seen.length).toBeGreaterThan(40);
  });
});
