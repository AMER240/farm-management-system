/**
 * End-to-end tests against a real PostgreSQL database.
 *
 * The suite truncates application tables. See the backend README for setting up
 * a disposable database and passing its URL through TEST_DATABASE_URL.
 */
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - n)));
};

describe('Farm API (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  const users: Record<
    'admin' | 'manager' | 'worker' | 'worker2' | 'inactive',
    { id: string; token: string }
  > = {} as never;

  const api = () => request(app.getHttpServer());
  const as = (who: keyof typeof users) => ({ Authorization: `Bearer ${users[who].token}` });

  async function truncateAll(): Promise<void> {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "ProductionRecord","HealthRecord","Animal","TaskComment","Task","StockMovement","InventoryItem","Harvest","Planting","CropType","Field","User" CASCADE',
    );
  }

  async function createUsers(): Promise<void> {
    const specs = [
      ['admin', Role.ADMIN, true],
      ['manager', Role.MANAGER, true],
      ['worker', Role.WORKER, true],
      ['worker2', Role.WORKER, true],
      ['inactive', Role.WORKER, false],
    ] as const;
    for (const [key, role, isActive] of specs) {
      const u = await prisma.user.create({
        data: {
          email: `${key}@test.local`,
          fullName: `Test ${key}`,
          passwordHash: 'x',
          role,
          isActive,
        },
      });
      users[key] = { id: u.id, token: await jwt.signAsync({ sub: u.id, role }) };
    }
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
    await truncateAll();
    await createUsers();
  });

  afterAll(async () => {
    if (!app) return;
    await truncateAll();
    await app.close();
  });

  describe('auth and permissions', () => {
    it('401 without a token, 200 for health', async () => {
      await api().get('/api/v1/fields').expect(401);
      await api().get('/health').expect(200, { status: 'ok' });
    });

    it('403 for WORKER writes and reports', async () => {
      await api()
        .post('/api/v1/fields')
        .set(as('worker'))
        .send({ name: 'X', area: '1' })
        .expect(403);
      await api().post('/api/v1/inventory/movements').set(as('worker')).send({}).expect(403);
      await api().get('/api/v1/reports/summary').set(as('worker')).expect(403);
    });

    it('400 for unknown properties (forbidNonWhitelisted)', async () => {
      await api()
        .post('/api/v1/fields')
        .set(as('manager'))
        .send({ name: 'Y', area: '1', hacker: true })
        .expect(400);
    });
  });

  describe('BE-05 fields, crops, planting and harvest', () => {
    let fieldId: string;
    let cropId: string;
    let plantingId: string;

    it('creates a field and crop type; decimals are strings', async () => {
      const field = await api()
        .post('/api/v1/fields')
        .set(as('manager'))
        .send({ name: 'North', area: '12.50', location: 'Barn' })
        .expect(201);
      expect(field.body).toMatchObject({ name: 'North', area: '12.5', activePlanting: null });
      fieldId = field.body.id;

      await api()
        .post('/api/v1/fields')
        .set(as('manager'))
        .send({ name: 'North', area: '1' })
        .expect(409);
      await api()
        .post('/api/v1/fields')
        .set(as('manager'))
        .send({ name: 'Zero', area: '0' })
        .expect(400);

      const crop = await api()
        .post('/api/v1/crop-types')
        .set(as('admin'))
        .send({ name: 'Wheat', expectedGrowthDays: 120 })
        .expect(201);
      cropId = crop.body.id;

      const list = await api().get('/api/v1/fields').set(as('worker')).expect(200);
      expect(list.body).toMatchObject({ total: 1, page: 1, limit: 20 });
    });

    it('validates planting FKs and dates', async () => {
      await api()
        .post('/api/v1/plantings')
        .set(as('manager'))
        .send({ fieldId: randomUUID(), cropTypeId: cropId, plantingDate: daysAgo(30) })
        .expect(404);
      await api()
        .post('/api/v1/plantings')
        .set(as('manager'))
        .send({
          fieldId,
          cropTypeId: cropId,
          plantingDate: daysAgo(30),
          expectedHarvestDate: daysAgo(31),
        })
        .expect(400);
      await api()
        .post('/api/v1/plantings')
        .set(as('manager'))
        .send({ fieldId, cropTypeId: cropId, plantingDate: '2026-02-30' })
        .expect(400);
    });

    it('allows only one active planting per field, even under concurrency', async () => {
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          api()
            .post('/api/v1/plantings')
            .set(as('manager'))
            .send({ fieldId, cropTypeId: cropId, plantingDate: daysAgo(30) }),
        ),
      );
      const codes = results.map((r) => r.status).sort();
      expect(codes).toEqual([201, 409, 409, 409, 409]);
      plantingId = results.find((r) => r.status === 201)!.body.id;
      expect(await prisma.planting.count({ where: { fieldId } })).toBe(1);
    });

    it('enforces harvest date, quantity and cycle rules', async () => {
      const url = `/api/v1/plantings/${plantingId}/harvests`;
      await api()
        .post(url)
        .set(as('manager'))
        .send({ quantity: '10', harvestDate: daysAgo(-1) })
        .expect(400);
      await api()
        .post(url)
        .set(as('manager'))
        .send({ quantity: '10', harvestDate: daysAgo(31) })
        .expect(400);
      await api()
        .post(url)
        .set(as('manager'))
        .send({ quantity: '0', harvestDate: daysAgo(1) })
        .expect(400);
      await api()
        .post(url)
        .set(as('worker'))
        .send({ quantity: '10', harvestDate: daysAgo(1) })
        .expect(403);

      const first = await api()
        .post(url)
        .set(as('manager'))
        .send({ quantity: '1000.250', harvestDate: daysAgo(2) })
        .expect(201);
      expect(first.body).toMatchObject({
        quantity: '1000.25',
        unit: 'KG',
        harvestDate: daysAgo(2),
      });

      const closed = await api()
        .get(`/api/v1/plantings/${plantingId}`)
        .set(as('worker'))
        .expect(200);
      expect(closed.body).toMatchObject({
        status: 'HARVESTED',
        harvestCount: 1,
        totalHarvestKg: '1000.25',
      });

      // Extra entry allowed before the next planting
      await api()
        .post(url)
        .set(as('manager'))
        .send({ quantity: '200', harvestDate: daysAgo(1) })
        .expect(201);

      // New cycle cannot start before the last harvest
      await api()
        .post('/api/v1/plantings')
        .set(as('manager'))
        .send({ fieldId, cropTypeId: cropId, plantingDate: daysAgo(3) })
        .expect(409);
      const next = await api()
        .post('/api/v1/plantings')
        .set(as('manager'))
        .send({ fieldId, cropTypeId: cropId, plantingDate: daysAgo(1) })
        .expect(201);

      // Old cycle is now closed for new entries
      await api()
        .post(url)
        .set(as('manager'))
        .send({ quantity: '5', harvestDate: daysAgo(0) })
        .expect(409);

      // Cancelled plantings cannot be harvested and cannot be reactivated
      await api()
        .patch(`/api/v1/plantings/${next.body.id}`)
        .set(as('manager'))
        .send({ status: 'CANCELLED' })
        .expect(200);
      await api()
        .post(`/api/v1/plantings/${next.body.id}/harvests`)
        .set(as('manager'))
        .send({ quantity: '5', harvestDate: daysAgo(0) })
        .expect(409);
      await api()
        .patch(`/api/v1/plantings/${next.body.id}`)
        .set(as('manager'))
        .send({ status: 'GROWING' })
        .expect(409);

      const history = await api().get(url).set(as('worker')).expect(200);
      expect(history.body.total).toBe(2);
    });

    it('filters plantings by field and status', async () => {
      const res = await api()
        .get(`/api/v1/plantings?fieldId=${fieldId}&status=HARVESTED`)
        .set(as('worker'))
        .expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].id).toBe(plantingId);
    });
  });

  describe('BE-06 inventory and stock', () => {
    let itemId: string;

    it('creates an item with zero balance and rejects OUT on empty stock', async () => {
      const res = await api()
        .post('/api/v1/inventory/items')
        .set(as('manager'))
        .send({ name: 'Feed', category: 'FEED', unit: 'KG', minQuantity: '10' })
        .expect(201);
      expect(res.body).toMatchObject({ currentQuantity: '0', minQuantity: '10', isLowStock: true });
      itemId = res.body.id;

      await api()
        .post('/api/v1/inventory/movements')
        .set(as('manager'))
        .send({ itemId, type: 'OUT', quantity: '1', reason: 'Feeding' })
        .expect(409);
    });

    it('never goes negative under concurrent OUT movements', async () => {
      const opening = await api()
        .post('/api/v1/inventory/movements')
        .set(as('manager'))
        .send({ itemId, type: 'IN', quantity: '100', reason: 'Opening balance' })
        .expect(201);
      expect(opening.body.balanceAfter).toBe('100');

      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          api()
            .post('/api/v1/inventory/movements')
            .set(as('manager'))
            .send({ itemId, type: 'OUT', quantity: '15', reason: 'Feeding' }),
        ),
      );
      const ok = results.filter((r) => r.status === 201).length;
      expect(ok).toBe(6);
      expect(results.filter((r) => r.status === 409)).toHaveLength(4);

      const item = await api()
        .get(`/api/v1/inventory/items/${itemId}`)
        .set(as('worker'))
        .expect(200);
      expect(item.body.currentQuantity).toBe('10');
      expect(item.body.isLowStock).toBe(true);

      const balances = results
        .filter((r) => r.status === 201)
        .map((r) => r.body.balanceAfter)
        .sort();
      expect(new Set(balances).size).toBe(6);
    });

    it('rolls back the balance when the movement insert fails', async () => {
      await prisma.$executeRaw`
        ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_test_reject_reason"
        CHECK ("reason" <> 'Should roll back')
      `;
      try {
        await api()
          .post('/api/v1/inventory/movements')
          .set(as('manager'))
          .send({ itemId, type: 'IN', quantity: '50', reason: 'Should roll back' })
          .expect(500);
      } finally {
        await prisma.$executeRaw`
          ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_test_reject_reason"
        `;
      }
      const item = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: itemId } });
      expect(item.currentQuantity.toString()).toBe('10');
    });

    it('lists alerts and movement history with filters', async () => {
      const alerts = await api().get('/api/v1/inventory/alerts').set(as('worker')).expect(200);
      expect(alerts.body.items.map((i: { id: string }) => i.id)).toContain(itemId);

      const history = await api()
        .get(`/api/v1/inventory/movements?itemId=${itemId}&type=OUT&limit=2`)
        .set(as('worker'))
        .expect(200);
      expect(history.body).toMatchObject({ total: 6, limit: 2 });
      expect(history.body.items).toHaveLength(2);
      expect(history.body.items[0]).toMatchObject({
        type: 'OUT',
        item: { id: itemId, unit: 'KG' },
      });
    });

    it('locks the unit after movements and requires whole PIECE quantities', async () => {
      await api()
        .patch(`/api/v1/inventory/items/${itemId}`)
        .set(as('manager'))
        .send({ unit: 'LITER' })
        .expect(409);
      const piece = await api()
        .post('/api/v1/inventory/items')
        .set(as('manager'))
        .send({ name: 'Vaccine', category: 'MEDICINE', unit: 'PIECE' })
        .expect(201);
      await api()
        .post('/api/v1/inventory/movements')
        .set(as('manager'))
        .send({ itemId: piece.body.id, type: 'IN', quantity: '1.5', reason: 'x' })
        .expect(400);
    });
  });

  describe('BE-07 tasks and comments', () => {
    let taskId: string;

    it('assigns only to active users', async () => {
      await api()
        .post('/api/v1/tasks')
        .set(as('manager'))
        .send({ title: 'Nope', assignedToId: users.inactive.id })
        .expect(400);
      const res = await api()
        .post('/api/v1/tasks')
        .set(as('manager'))
        .send({
          title: 'Fix pump',
          assignedToId: users.worker.id,
          priority: 'HIGH',
          dueDate: daysAgo(0),
        })
        .expect(201);
      expect(res.body).toMatchObject({
        status: 'TODO',
        isOverdue: false,
        createdBy: { id: users.manager.id },
      });
      taskId = res.body.id;
      await prisma.task.create({
        data: {
          title: 'Overdue chore',
          assignedToId: users.worker2.id,
          createdById: users.manager.id,
          dueDate: new Date(`${daysAgo(3)}T00:00:00Z`),
        },
      });
    });

    it('includes undated tasks in overdue=false while respecting worker ownership', async () => {
      const task = await prisma.task.create({
        data: {
          title: 'Unscheduled check',
          assignedToId: users.worker.id,
          createdById: users.manager.id,
        },
      });
      try {
        const url = '/api/v1/tasks?overdue=false';
        const own = await api().get(url).set(as('worker')).expect(200);
        expect(own.body.items).toContainEqual(
          expect.objectContaining({ id: task.id, dueDate: null, isOverdue: false }),
        );
        const other = await api().get(url).set(as('worker2')).expect(200);
        expect(other.body.items.map((row: { id: string }) => row.id)).not.toContain(task.id);
      } finally {
        await prisma.task.delete({ where: { id: task.id } });
      }
    });

    it('workers only see and change their own tasks', async () => {
      const own = await api().get('/api/v1/tasks').set(as('worker')).expect(200);
      expect(own.body.items.map((t: { id: string }) => t.id)).toEqual([taskId]);
      await api().get(`/api/v1/tasks/${taskId}`).set(as('worker2')).expect(403);
      await api()
        .patch(`/api/v1/tasks/${taskId}/status`)
        .set(as('worker2'))
        .send({ status: 'IN_PROGRESS' })
        .expect(403);
      await api()
        .post(`/api/v1/tasks/${taskId}/comments`)
        .set(as('worker2'))
        .send({ content: 'hi' })
        .expect(403);
      await api()
        .patch(`/api/v1/tasks/${taskId}`)
        .set(as('worker'))
        .send({ title: 'x' })
        .expect(403);
    });

    it('follows TODO -> IN_PROGRESS -> DONE; only managers reopen', async () => {
      const status = (who: keyof typeof users, s: string) =>
        api().patch(`/api/v1/tasks/${taskId}/status`).set(as(who)).send({ status: s });
      await status('worker', 'DONE').expect(409);
      await status('worker', 'IN_PROGRESS').expect(200);
      const done = await status('worker', 'DONE').expect(200);
      expect(done.body.completedAt).not.toBeNull();
      await status('worker', 'TODO').expect(409);
      const reopened = await status('manager', 'TODO').expect(200);
      expect(reopened.body.completedAt).toBeNull();
    });

    it('supports comments and filters including overdue', async () => {
      await api()
        .post(`/api/v1/tasks/${taskId}/comments`)
        .set(as('worker'))
        .send({ content: '  ' })
        .expect(400);
      await api()
        .post(`/api/v1/tasks/${taskId}/comments`)
        .set(as('worker'))
        .send({ content: 'On it' })
        .expect(201);
      const comments = await api()
        .get(`/api/v1/tasks/${taskId}/comments`)
        .set(as('manager'))
        .expect(200);
      expect(comments.body.items[0]).toMatchObject({
        content: 'On it',
        user: { id: users.worker.id },
      });

      const overdue = await api().get('/api/v1/tasks?overdue=true').set(as('manager')).expect(200);
      expect(overdue.body.items).toHaveLength(1);
      expect(overdue.body.items[0]).toMatchObject({ title: 'Overdue chore', isOverdue: true });

      const high = await api()
        .get('/api/v1/tasks?priority=HIGH&status=TODO')
        .set(as('admin'))
        .expect(200);
      expect(high.body.items.map((t: { id: string }) => t.id)).toEqual([taskId]);
    });
  });

  describe('BE-08 reports', () => {
    it('returns known totals; harvest range boundaries are inclusive', async () => {
      // Harvests seeded above: 1000.25 kg at daysAgo(2), 200 kg at daysAgo(1)
      const both = await api()
        .get(`/api/v1/reports/summary?from=${daysAgo(2)}&to=${daysAgo(1)}`)
        .set(as('manager'))
        .expect(200);
      expect(both.body).toMatchObject({
        range: { from: daysAgo(2), to: daysAgo(1), days: 2 },
        fields: { total: 1, active: 0 },
        plantings: { active: 0 },
        harvest: { totalKg: '1200.25', count: 2 },
        inventory: { lowStockCount: 2 },
        tasks: { total: 2, byStatus: { TODO: 2, IN_PROGRESS: 0, DONE: 0 }, overdue: 1 },
        animals: { total: 0, byType: [], byStatus: [] },
        production: { totals: [] },
      });

      const one = await api()
        .get(`/api/v1/reports/summary?from=${daysAgo(1)}&to=${daysAgo(0)}`)
        .set(as('admin'))
        .expect(200);
      expect(one.body.harvest).toEqual({ totalKg: '200', count: 1 });
    });

    it('returns a zero-filled daily harvest series', async () => {
      const res = await api()
        .get(`/api/v1/reports/harvest?from=${daysAgo(3)}&to=${daysAgo(0)}`)
        .set(as('manager'))
        .expect(200);
      expect(res.body.points).toEqual([
        { date: daysAgo(3), quantity: '0' },
        { date: daysAgo(2), quantity: '1000.25' },
        { date: daysAgo(1), quantity: '200' },
        { date: daysAgo(0), quantity: '0' },
      ]);
      const prod = await api().get('/api/v1/reports/production').set(as('manager')).expect(200);
      expect(prod.body.series).toEqual([]);
      expect(prod.body.range.days).toBe(30);
    });

    it('validates the range', async () => {
      await api()
        .get('/api/v1/reports/summary?from=2025-01-01&to=2026-01-02')
        .set(as('manager'))
        .expect(400);
      await api()
        .get('/api/v1/reports/harvest?from=2026-02-02&to=2026-02-01')
        .set(as('manager'))
        .expect(400);
      await api().get('/api/v1/reports/harvest?from=yesterday').set(as('manager')).expect(400);
    });

    it('downloads a report as CSV or HTML', async () => {
      const range = `from=${daysAgo(2)}&to=${daysAgo(1)}`;
      const csv = await api()
        .get(`/api/v1/reports/harvest/export?${range}&format=csv`)
        .set(as('manager'))
        .expect(200)
        .expect('Content-Type', 'text/csv; charset=utf-8')
        .expect(
          'Content-Disposition',
          `attachment; filename="harvest_${daysAgo(2)}_${daysAgo(1)}.csv"`,
        );
      expect(csv.text).toBe(
        `\uFEFFDate,Quantity (KG)\r\n${daysAgo(2)},1000.25\r\n${daysAgo(1)},200\r\n`,
      );

      const html = await api()
        .get('/api/v1/reports/tasks/export?format=html')
        .set(as('admin'))
        .expect(200)
        .expect('Content-Type', 'text/html; charset=utf-8');
      expect(html.text).toContain('<td>worker@test.local</td>');

      await api()
        .get(`/api/v1/reports/production/export?${range}&format=csv`)
        .set(as('manager'))
        .expect(200);
    });

    it('protects and validates report exports', async () => {
      const url = '/api/v1/reports/harvest/export';
      await api().get(`${url}?format=csv`).expect(401);
      await api().get(`${url}?format=csv`).set(as('worker')).expect(403);
      await api().get(url).set(as('manager')).expect(400);
      await api().get(`${url}?format=pdf`).set(as('manager')).expect(400);
      await api()
        .get(`/api/v1/reports/tasks/export?format=csv&from=${daysAgo(1)}`)
        .set(as('manager'))
        .expect(400);
    });

    it('reports zeros for an empty database', async () => {
      await truncateAll();
      await createUsers();
      const res = await api().get('/api/v1/reports/summary').set(as('manager')).expect(200);
      expect(res.body).toMatchObject({
        fields: { total: 0, active: 0 },
        harvest: { totalKg: '0', count: 0 },
        inventory: { lowStockCount: 0, lowStockItems: [] },
        tasks: { total: 0, byStatus: { TODO: 0, IN_PROGRESS: 0, DONE: 0 }, overdue: 0 },
      });
    });
  });

  describe('concurrent writes', () => {
    // Hold the target row until both HTTP requests are queued in order.
    // Observe actual lock waits instead of guessing request timing with sleeps.
    async function queueWrites(
      table: 'Field' | 'InventoryItem',
      id: string,
      first: request.Test,
      second: request.Test,
    ) {
      const pending: Promise<request.Response>[] = [];
      await prisma.$transaction(async (tx) => {
        if (table === 'Field') {
          await tx.$queryRaw`SELECT id FROM "Field" WHERE id = ${id}::uuid FOR UPDATE`;
        } else {
          await tx.$queryRaw`SELECT id FROM "InventoryItem" WHERE id = ${id}::uuid FOR UPDATE`;
        }
        for (const write of [first, second]) {
          pending.push(write.then((res) => res));
          const deadline = Date.now() + 2000;
          while (true) {
            const waits = await tx.$queryRaw<{ pid: number }[]>`
              SELECT DISTINCT pid FROM pg_locks
              WHERE NOT granted AND pid IN (
                SELECT pid FROM pg_locks WHERE relation = ${'"' + table + '"'}::regclass
              )`;
            if (waits.length >= pending.length) break;
            if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${table} lock`);
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
        }
      });
      return Promise.all(pending);
    }

    it.each([
      { status: 'CANCELLED' },
      { status: 'GROWING' },
      { plantingDate: daysAgo(1) },
      { expectedHarvestDate: daysAgo(3) },
    ])('protects harvest history against %j', async (patch) => {
      const field = await prisma.field.create({ data: { name: randomUUID(), area: 1 } });
      const crop = await prisma.cropType.create({
        data: { name: randomUUID(), expectedGrowthDays: 30 },
      });
      const planting = await prisma.planting.create({
        data: {
          fieldId: field.id,
          cropTypeId: crop.id,
          plantingDate: new Date(daysAgo(30)),
          expectedHarvestDate: new Date(daysAgo(0)),
        },
      });
      const url = `/api/v1/plantings/${planting.id}`;
      const [harvest, update] = await queueWrites(
        'Field',
        field.id,
        api()
          .post(url + '/harvests')
          .set(as('manager'))
          .send({ quantity: '10', harvestDate: daysAgo(2) }),
        api().patch(url).set(as('manager')).send(patch),
      );
      expect(harvest.status).toBe(201);
      expect(update.status).toBe(409);
      const saved = await prisma.planting.findUniqueOrThrow({
        where: { id: planting.id },
        include: { harvests: true },
      });
      expect(saved).toMatchObject({
        status: 'HARVESTED',
        plantingDate: planting.plantingDate,
        expectedHarvestDate: planting.expectedHarvestDate,
        harvests: [{ id: harvest.body.id }],
      });
    });

    it.each(['movement', 'unit'])('serializes the first movement with %s first', async (winner) => {
      const item = await prisma.inventoryItem.create({
        data: { name: randomUUID(), category: 'FEED', unit: 'KG' },
      });
      const unit = api()
        .patch('/api/v1/inventory/items/' + item.id)
        .set(as('manager'))
        .send({ unit: 'PIECE' });
      const movement = api()
        .post('/api/v1/inventory/movements')
        .set(as('manager'))
        .send({ itemId: item.id, type: 'IN', quantity: '1.5', reason: 'Opening balance' });
      const movementFirst = winner === 'movement';
      const responses = await queueWrites(
        'InventoryItem',
        item.id,
        movementFirst ? movement : unit,
        movementFirst ? unit : movement,
      );
      expect(responses.map((r) => r.status)).toEqual(movementFirst ? [201, 409] : [200, 400]);
      const saved = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
      expect(saved.unit).toBe(movementFirst ? 'KG' : 'PIECE');
      expect(saved.currentQuantity.toString()).toBe(movementFirst ? '1.5' : '0');
      expect(await prisma.stockMovement.count({ where: { itemId: item.id } })).toBe(
        movementFirst ? 1 : 0,
      );
    });
  });
});
