/**
 * BE-10 (V1 compliance) against a real PostgreSQL database: archive lifecycle
 * for fields, crop types and inventory items, and the employee task report.
 * Health record archiving is covered in animals.int-spec.ts.
 *
 * The suite truncates application tables (TEST_DATABASE_URL must end in _test).
 */
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role, TaskStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysFromToday = (n: number) => {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + n)));
};
const dateOnly = (s: string) => new Date(`${s}T00:00:00Z`);

describe('BE-10 V1 compliance (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  type Who = 'admin' | 'manager' | 'worker' | 'worker2' | 'inactive' | 'inactiveIdle';
  const users = {} as Record<Who, { id: string; token: string }>;

  const api = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${users[who].token}` });

  const truncateAll = () =>
    prisma.$executeRawUnsafe(
      'TRUNCATE "ProductionRecord","HealthRecord","Animal","TaskComment","Task","StockMovement","InventoryItem","Harvest","Planting","CropType","Field","User" CASCADE',
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
    await truncateAll();
    const specs: [Who, string, Role, boolean][] = [
      ['admin', 'Admin Ada', Role.ADMIN, true],
      ['manager', 'Manager Mia', Role.MANAGER, true],
      ['worker', 'Worker Ali', Role.WORKER, true],
      ['worker2', 'Worker Zeynep', Role.WORKER, true],
      ['inactive', 'Former Fatma', Role.WORKER, false],
      ['inactiveIdle', 'Former Idle', Role.WORKER, false],
    ];
    for (const [key, fullName, role, isActive] of specs) {
      const u = await prisma.user.create({
        data: { email: `${key}@test.local`, fullName, passwordHash: 'x', role, isActive },
      });
      users[key] = { id: u.id, token: await jwt.signAsync({ sub: u.id, role }) };
    }
  });

  afterAll(async () => {
    if (!app) return;
    await truncateAll();
    await app.close();
  });

  const createField = async (name: string) =>
    (await api().post('/api/v1/fields').set(as('manager')).send({ name, area: '2.5' }).expect(201))
      .body as { id: string };
  const createCrop = async (name: string) =>
    (
      await api()
        .post('/api/v1/crop-types')
        .set(as('manager'))
        .send({ name, expectedGrowthDays: 90 })
        .expect(201)
    ).body as { id: string };
  const plant = (fieldId: string, cropTypeId: string, plantingDate: string) =>
    api().post('/api/v1/plantings').set(as('manager')).send({ fieldId, cropTypeId, plantingDate });

  describe('fields', () => {
    it('archives a field, keeps its planting history and blocks new plantings', async () => {
      const field = await createField('Archive North');
      const crop = await createCrop('Archive Barley');
      const planting = (await plant(field.id, crop.id, daysFromToday(-30)).expect(201)).body;

      // A running cycle must be closed first.
      await api().post(`/api/v1/fields/${field.id}/archive`).set(as('manager')).expect(409);
      await api()
        .patch(`/api/v1/plantings/${planting.id}`)
        .set(as('manager'))
        .send({ status: 'CANCELLED' })
        .expect(200);

      await api().post(`/api/v1/fields/${field.id}/archive`).set(as('worker')).expect(403);
      const archived = await api()
        .post(`/api/v1/fields/${field.id}/archive`)
        .set(as('manager'))
        .expect(200);
      expect(archived.body).toMatchObject({ id: field.id, isArchived: true });
      expect(typeof archived.body.archivedAt).toBe('string');
      const again = await api()
        .post(`/api/v1/fields/${field.id}/archive`)
        .set(as('admin'))
        .expect(200);
      expect(again.body.archivedAt).toBe(archived.body.archivedAt);

      // Hidden by default, readable on request and by id.
      const active = await api().get('/api/v1/fields').set(as('worker')).expect(200);
      expect(active.body.items.map((f: { id: string }) => f.id)).not.toContain(field.id);
      const onlyArchived = await api()
        .get('/api/v1/fields?archived=true')
        .set(as('worker'))
        .expect(200);
      expect(onlyArchived.body.items.map((f: { id: string }) => f.id)).toEqual([field.id]);
      await api().get(`/api/v1/fields/${field.id}`).set(as('worker')).expect(200);

      // History and parent references stay readable.
      const history = await api()
        .get(`/api/v1/plantings?fieldId=${field.id}`)
        .set(as('worker'))
        .expect(200);
      expect(history.body.items[0]).toMatchObject({
        id: planting.id,
        field: { id: field.id, name: 'Archive North' },
      });
      expect(await prisma.field.count({ where: { id: field.id } })).toBe(1);

      // No new operational use while archived.
      const blocked = await plant(field.id, crop.id, daysFromToday(-1)).expect(409);
      expect(blocked.body.message).toContain('Field is archived');

      const restored = await api()
        .post(`/api/v1/fields/${field.id}/restore`)
        .set(as('manager'))
        .expect(200);
      expect(restored.body).toMatchObject({ isArchived: false, archivedAt: null });
      await plant(field.id, crop.id, daysFromToday(-1)).expect(201);
    });

    it('blocks late harvests on an archived field but keeps harvest history readable', async () => {
      const field = await createField('Archive South');
      const crop = await createCrop('Archive Oats');
      const planting = (await plant(field.id, crop.id, daysFromToday(-60)).expect(201)).body;
      await api()
        .post(`/api/v1/plantings/${planting.id}/harvests`)
        .set(as('manager'))
        .send({ quantity: '100', harvestDate: daysFromToday(-2) })
        .expect(201);
      await api().post(`/api/v1/fields/${field.id}/archive`).set(as('manager')).expect(200);

      await api()
        .post(`/api/v1/plantings/${planting.id}/harvests`)
        .set(as('manager'))
        .send({ quantity: '5', harvestDate: daysFromToday(-1) })
        .expect(409);
      const harvests = await api()
        .get(`/api/v1/plantings/${planting.id}/harvests`)
        .set(as('worker'))
        .expect(200);
      expect(harvests.body.total).toBe(1);
    });

    it('returns 404 for unknown fields and 400 for an invalid archived filter', async () => {
      await api().post(`/api/v1/fields/${randomUUID()}/archive`).set(as('manager')).expect(404);
      await api().post(`/api/v1/fields/${randomUUID()}/restore`).set(as('manager')).expect(404);
      await api().get('/api/v1/fields?archived=maybe').set(as('worker')).expect(400);
    });
  });

  describe('crop types', () => {
    it('archives a crop type without touching running plantings', async () => {
      const crop = await createCrop('Archive Rye');
      const field = await createField('Archive East');
      const running = (await plant(field.id, crop.id, daysFromToday(-10)).expect(201)).body;

      await api().post(`/api/v1/crop-types/${crop.id}/archive`).set(as('worker')).expect(403);
      const archived = await api()
        .post(`/api/v1/crop-types/${crop.id}/archive`)
        .set(as('manager'))
        .expect(200);
      expect(archived.body).toMatchObject({ id: crop.id, isArchived: true });

      const list = await api().get('/api/v1/crop-types').set(as('worker')).expect(200);
      expect(list.body.items.map((c: { id: string }) => c.id)).not.toContain(crop.id);
      const all = await api().get('/api/v1/crop-types?archived=all').set(as('worker')).expect(200);
      expect(all.body.items.map((c: { id: string }) => c.id)).toContain(crop.id);
      const byId = await api().get(`/api/v1/crop-types/${crop.id}`).set(as('worker')).expect(200);
      expect(byId.body.isArchived).toBe(true);

      // The running planting keeps working and keeps its crop type reference.
      const cur = await api().get(`/api/v1/plantings/${running.id}`).set(as('worker')).expect(200);
      expect(cur.body.cropType).toEqual({ id: crop.id, name: 'Archive Rye' });
      await api()
        .patch(`/api/v1/plantings/${running.id}`)
        .set(as('manager'))
        .send({ status: 'GROWING' })
        .expect(200);

      const other = await createField('Archive West');
      const blocked = await plant(other.id, crop.id, daysFromToday(-1)).expect(409);
      expect(blocked.body.message).toContain('Crop type is archived');

      await api().post(`/api/v1/crop-types/${crop.id}/restore`).set(as('manager')).expect(200);
      await plant(other.id, crop.id, daysFromToday(-1)).expect(201);
      await api().get(`/api/v1/crop-types/${randomUUID()}`).set(as('worker')).expect(404);
    });
  });

  describe('inventory items', () => {
    it('archives an item, keeps movement history and blocks new movements', async () => {
      const item = (
        await api()
          .post('/api/v1/inventory/items')
          .set(as('manager'))
          .send({ name: 'Archive Feed', category: 'FEED', unit: 'KG', minQuantity: '50' })
          .expect(201)
      ).body;
      const movement = { itemId: item.id, type: 'IN', quantity: '20', reason: 'Opening' };
      await api().post('/api/v1/inventory/movements').set(as('manager')).send(movement).expect(201);

      // Low stock (20 <= 50) before archiving.
      let alerts = await api().get('/api/v1/inventory/alerts').set(as('worker')).expect(200);
      expect(alerts.body.items.map((i: { id: string }) => i.id)).toContain(item.id);

      await api().post(`/api/v1/inventory/items/${item.id}/archive`).set(as('worker')).expect(403);
      const archived = await api()
        .post(`/api/v1/inventory/items/${item.id}/archive`)
        .set(as('admin'))
        .expect(200);
      expect(archived.body).toMatchObject({
        isArchived: true,
        isLowStock: false,
        currentQuantity: '20',
      });

      const blocked = await api()
        .post('/api/v1/inventory/movements')
        .set(as('manager'))
        .send({ ...movement, type: 'OUT', quantity: '1' })
        .expect(409);
      expect(blocked.body.message).toContain('Inventory item is archived');

      alerts = await api().get('/api/v1/inventory/alerts').set(as('worker')).expect(200);
      expect(alerts.body.items.map((i: { id: string }) => i.id)).not.toContain(item.id);
      const list = await api().get('/api/v1/inventory/items').set(as('worker')).expect(200);
      expect(list.body.items.map((i: { id: string }) => i.id)).not.toContain(item.id);
      const archivedList = await api()
        .get('/api/v1/inventory/items?archived=true&lowStock=false')
        .set(as('worker'))
        .expect(200);
      expect(archivedList.body.items.map((i: { id: string }) => i.id)).toEqual([item.id]);
      await api().get(`/api/v1/inventory/items/${item.id}`).set(as('worker')).expect(200);

      const history = await api()
        .get(`/api/v1/inventory/movements?itemId=${item.id}`)
        .set(as('worker'))
        .expect(200);
      expect(history.body.items).toEqual([
        expect.objectContaining({ item: { id: item.id, name: 'Archive Feed', unit: 'KG' } }),
      ]);

      const summary = await api().get('/api/v1/reports/summary').set(as('manager')).expect(200);
      expect(summary.body.inventory.lowStockItems.map((i: { id: string }) => i.id)).not.toContain(
        item.id,
      );

      await api().post(`/api/v1/inventory/items/${item.id}/restore`).set(as('manager')).expect(200);
      await api()
        .post('/api/v1/inventory/movements')
        .set(as('manager'))
        .send({ ...movement, type: 'OUT', quantity: '1' })
        .expect(201);
      expect(await prisma.stockMovement.count({ where: { itemId: item.id } })).toBe(2);
      await api()
        .post(`/api/v1/inventory/items/${randomUUID()}/archive`)
        .set(as('manager'))
        .expect(404);
    });

    it('excludes archived fields from the summary field count', async () => {
      const before = (await api().get('/api/v1/reports/summary').set(as('manager')).expect(200))
        .body.fields.total;
      const field = await createField('Archive Count');
      await api().post(`/api/v1/fields/${field.id}/archive`).set(as('manager')).expect(200);
      const after = (await api().get('/api/v1/reports/summary').set(as('manager')).expect(200)).body
        .fields.total;
      expect(after).toBe(before);
    });
  });

  describe('employee task report', () => {
    const url = '/api/v1/reports/tasks';

    it('is ADMIN/MANAGER only', async () => {
      await api().get(url).expect(401);
      await api().get(url).set(as('worker')).expect(403);
      await api().get(url).set(as('manager')).expect(200);
      await api().get(url).set(as('admin')).expect(200);
    });

    it('lists active employees with zero counts when there are no tasks', async () => {
      const res = await api().get(url).set(as('manager')).expect(200);
      expect(res.body.asOf).toBe(daysFromToday(0));
      expect(res.body.employees.map((e: { name: string }) => e.name)).toEqual([
        'Admin Ada',
        'Manager Mia',
        'Worker Ali',
        'Worker Zeynep',
      ]);
      for (const e of res.body.employees) {
        expect(e).toMatchObject({ totalAssigned: 0, completed: 0, open: 0, overdue: 0 });
      }
      expect(res.body.totals).toEqual({ totalAssigned: 0, completed: 0, open: 0, overdue: 0 });
    });

    it('counts completed, open and overdue tasks per employee', async () => {
      const task = (
        assignee: Who,
        status: TaskStatus,
        dueDate: string | null,
        completedAt: Date | null = null,
      ) =>
        prisma.task.create({
          data: {
            title: `${assignee} ${status} ${dueDate ?? 'none'}`,
            assignedToId: users[assignee].id,
            createdById: users.manager.id,
            status,
            dueDate: dueDate ? dateOnly(dueDate) : null,
            completedAt,
          },
        });
      await Promise.all([
        task('worker', TaskStatus.DONE, daysFromToday(-5), new Date()), // done late: not overdue
        task('worker', TaskStatus.DONE, null, new Date()),
        task('worker', TaskStatus.TODO, daysFromToday(-1)), // overdue
        task('worker', TaskStatus.IN_PROGRESS, daysFromToday(-3)), // overdue
        task('worker', TaskStatus.TODO, daysFromToday(0)), // due today: not overdue
        task('worker', TaskStatus.TODO, null), // no due date: never overdue
        task('worker2', TaskStatus.IN_PROGRESS, daysFromToday(2)),
        task('inactive', TaskStatus.TODO, daysFromToday(-10)), // overdue, user deactivated
      ]);

      const res = await api().get(url).set(as('admin')).expect(200);
      const byName = Object.fromEntries(
        res.body.employees.map((e: { name: string }) => [e.name, e]),
      );
      expect(Object.keys(byName)).toEqual([
        'Admin Ada',
        'Former Fatma',
        'Manager Mia',
        'Worker Ali',
        'Worker Zeynep',
      ]);
      expect(byName['Worker Ali']).toEqual({
        id: users.worker.id,
        name: 'Worker Ali',
        email: 'worker@test.local',
        role: 'WORKER',
        active: true,
        totalAssigned: 6,
        completed: 2,
        open: 4,
        overdue: 2,
      });
      expect(byName['Worker Zeynep']).toMatchObject({ totalAssigned: 1, open: 1, overdue: 0 });
      expect(byName['Former Fatma']).toMatchObject({ active: false, totalAssigned: 1, overdue: 1 });
      expect(byName['Admin Ada']).toMatchObject({ totalAssigned: 0 });
      expect(res.body.totals).toEqual({ totalAssigned: 8, completed: 2, open: 6, overdue: 3 });

      // Same overdue rule as the dashboard summary.
      const summary = await api().get('/api/v1/reports/summary').set(as('manager')).expect(200);
      expect(summary.body.tasks.overdue).toBe(res.body.totals.overdue);
      expect(summary.body.tasks.total).toBe(res.body.totals.totalAssigned);
    });
  });
});
