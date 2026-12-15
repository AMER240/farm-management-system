/**
 * BE-03 animals and health records against a real PostgreSQL database.
 * Truncates application tables: use a disposable TEST_DATABASE_URL.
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
const daysFromToday = (n: number) => {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + n)));
};

type Who = 'admin' | 'manager' | 'worker';
type AnimalBody = { id: string; tagNumber: string; status: string; isArchived: boolean };

describe('BE-03 animals and health records (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tokens = {} as Record<Who, string>;

  const api = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${tokens[who]}` });
  const truncateAll = () =>
    prisma.$executeRawUnsafe('TRUNCATE "ProductionRecord","HealthRecord","Animal","User" CASCADE');

  const createAnimal = async (body: Record<string, unknown>): Promise<AnimalBody> => {
    const res = await api()
      .post('/api/v1/animals')
      .set(as('manager'))
      .send({ type: 'COW', gender: 'FEMALE', birthDate: '2023-04-15', ...body })
      .expect(201);
    return res.body as AnimalBody;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    const jwt = app.get(JwtService);
    await truncateAll();
    for (const [who, role] of [
      ['admin', Role.ADMIN],
      ['manager', Role.MANAGER],
      ['worker', Role.WORKER],
    ] as const) {
      const u = await prisma.user.create({
        data: { email: `${who}@animals.test`, fullName: who, passwordHash: 'x', role },
      });
      tokens[who] = await jwt.signAsync({ sub: u.id, role });
    }
  });

  afterAll(async () => {
    if (!app) return;
    try {
      if (prisma) await truncateAll();
    } finally {
      await app.close();
    }
  });

  describe('animals', () => {
    let cow: AnimalBody;
    let hen: AnimalBody;

    beforeAll(async () => {
      cow = await createAnimal({ tagNumber: ' tr-0001 ', name: 'Sarıkız' });
      hen = await createAnimal({ tagNumber: 'TR-0100', type: 'CHICKEN' });
      await createAnimal({ tagNumber: 'GB-0002', type: 'SHEEP', gender: 'MALE' });
    });

    it('creates ACTIVE animals with a normalised tag and the response contract', async () => {
      const res = await api().get(`/api/v1/animals/${cow.id}`).set(as('worker')).expect(200);
      expect(res.body).toEqual({
        id: cow.id,
        tagNumber: 'TR-0001',
        name: 'Sarıkız',
        type: 'COW',
        birthDate: '2023-04-15',
        gender: 'FEMALE',
        status: 'ACTIVE',
        isArchived: false,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('lets WORKER read but not write', async () => {
      await api().get('/api/v1/animals').set(as('worker')).expect(200);
      await api()
        .post('/api/v1/animals')
        .set(as('worker'))
        .send({ tagNumber: 'W-1', type: 'COW', gender: 'FEMALE', birthDate: '2023-01-01' })
        .expect(403);
      await api()
        .patch(`/api/v1/animals/${cow.id}`)
        .set(as('worker'))
        .send({ status: 'SICK' })
        .expect(403);
      await api().get('/api/v1/animals').expect(401);
    });

    it('rejects duplicate tags case-insensitively, future birth dates and bad input', async () => {
      const dup = await api()
        .post('/api/v1/animals')
        .set(as('admin'))
        .send({ tagNumber: 'Tr-0001', type: 'GOAT', gender: 'MALE', birthDate: '2023-01-01' })
        .expect(409);
      expect(dup.body.message).toBe('An animal with this tagNumber already exists');
      await api()
        .post('/api/v1/animals')
        .set(as('admin'))
        .send({ tagNumber: 'F-1', type: 'GOAT', gender: 'MALE', birthDate: daysFromToday(1) })
        .expect(400);
      await api()
        .post('/api/v1/animals')
        .set(as('admin'))
        .send({ tagNumber: 'F-2', type: 'HORSE', gender: 'MALE', birthDate: '2023-02-30' })
        .expect(400);
      await api()
        .patch(`/api/v1/animals/${hen.id}`)
        .set(as('admin'))
        .send({ tagNumber: 'tr-0001' })
        .expect(409);
    });

    it('filters by type, status and tag with pagination', async () => {
      const byType = await api().get('/api/v1/animals?type=CHICKEN').set(as('worker')).expect(200);
      expect(byType.body.items.map((a: AnimalBody) => a.tagNumber)).toEqual(['TR-0100']);

      const byTag = await api().get('/api/v1/animals?tag=tr-0&limit=1').set(as('worker'));
      expect(byTag.body).toMatchObject({ total: 2, page: 1, limit: 1 });
      expect(byTag.body.items[0].tagNumber).toBe('TR-0001');

      const sick = await api().get('/api/v1/animals?status=SICK').set(as('worker')).expect(200);
      expect(sick.body.total).toBe(0);

      await api().get('/api/v1/animals?status=LOST').set(as('worker')).expect(400);
      await api().get('/api/v1/animals?limit=101').set(as('worker')).expect(400);
    });

    it('returns 404 for unknown animals and 400 for malformed ids', async () => {
      await api().get(`/api/v1/animals/${randomUUID()}`).set(as('worker')).expect(404);
      await api().get('/api/v1/animals/not-a-uuid').set(as('worker')).expect(400);
    });

    it('follows the status life cycle and archives on SOLD', async () => {
      const sheep = await createAnimal({ tagNumber: 'LC-1', type: 'SHEEP' });
      const path = `/api/v1/animals/${sheep.id}`;
      await api().patch(path).set(as('manager')).send({ status: 'SICK' }).expect(200);
      await api().patch(path).set(as('manager')).send({ status: 'ACTIVE' }).expect(200);
      const sold = await api().patch(path).set(as('manager')).send({ status: 'SOLD' }).expect(200);
      expect(sold.body).toMatchObject({ status: 'SOLD', isArchived: true });

      const back = await api().patch(path).set(as('admin')).send({ status: 'ACTIVE' }).expect(409);
      expect(back.body.message).toContain('archived as SOLD');
      await api().patch(path).set(as('admin')).send({ name: 'Late edit' }).expect(409);
      // Animals are archived, never deleted.
      await api().delete(path).set(as('admin')).expect(404);
    });
  });

  describe('health records', () => {
    let animal: AnimalBody;
    let other: AnimalBody;
    let base: string;

    beforeAll(async () => {
      animal = await createAnimal({ tagNumber: 'HR-1', birthDate: '2025-01-01' });
      other = await createAnimal({ tagNumber: 'HR-2' });
      base = `/api/v1/animals/${animal.id}/health-records`;
    });

    it('creates, lists newest first, updates and archives records', async () => {
      const first = await api()
        .post(base)
        .set(as('manager'))
        .send({ diagnosis: ' Mastitis ', treatment: 'Antibiotics', recordDate: '2026-01-10' })
        .expect(201);
      expect(first.body).toMatchObject({
        animalId: animal.id,
        diagnosis: 'Mastitis',
        treatment: 'Antibiotics',
        recordDate: '2026-01-10',
        notes: null,
      });
      await api()
        .post(base)
        .set(as('admin'))
        .send({ diagnosis: 'Check-up', recordDate: daysFromToday(0) })
        .expect(201);

      const list = await api().get(base).set(as('worker')).expect(200);
      expect(list.body.total).toBe(2);
      expect(list.body.items.map((r: { diagnosis: string }) => r.diagnosis)).toEqual([
        'Check-up',
        'Mastitis',
      ]);
      const ranged = await api()
        .get(`${base}?from=2026-01-01&to=2026-01-31`)
        .set(as('worker'))
        .expect(200);
      expect(ranged.body.total).toBe(1);

      const patched = await api()
        .patch(`${base}/${first.body.id}`)
        .set(as('manager'))
        .send({ treatment: null, notes: 'Recovered' })
        .expect(200);
      expect(patched.body).toMatchObject({ treatment: null, notes: 'Recovered' });

      // DELETE is kept for existing clients but only archives the record.
      await api().delete(`${base}/${first.body.id}`).set(as('manager')).expect(204);
      const kept = await prisma.healthRecord.findUniqueOrThrow({ where: { id: first.body.id } });
      expect(kept.animalId).toBe(animal.id);
      expect(kept.archivedAt).not.toBeNull();
      // Archived records can still be corrected.
      await api()
        .patch(`${base}/${first.body.id}`)
        .set(as('manager'))
        .send({ notes: 'Corrected' })
        .expect(200);

      const active = await api().get(base).set(as('worker')).expect(200);
      expect(active.body.items.map((r: { diagnosis: string }) => r.diagnosis)).toEqual([
        'Check-up',
      ]);
      const archived = await api().get(`${base}?archived=true`).set(as('worker')).expect(200);
      expect(archived.body.items).toEqual([
        expect.objectContaining({ id: first.body.id, isArchived: true, notes: 'Corrected' }),
      ]);
      const all = await api().get(`${base}?archived=all`).set(as('worker')).expect(200);
      expect(all.body.total).toBe(2);
      await api().get(`${base}?archived=yes`).set(as('worker')).expect(400);

      const restored = await api()
        .post(`${base}/${first.body.id}/restore`)
        .set(as('manager'))
        .expect(200);
      expect(restored.body).toMatchObject({ isArchived: false, archivedAt: null });
      expect((await api().get(base).set(as('worker')).expect(200)).body.total).toBe(2);
    });

    it('archives with POST .../archive idempotently and never deletes the row', async () => {
      const rec = await api()
        .post(base)
        .set(as('manager'))
        .send({ diagnosis: 'Lameness', recordDate: '2026-02-01' })
        .expect(201);
      const url = `${base}/${rec.body.id}/archive`;
      await api().post(url).set(as('worker')).expect(403);
      const first = await api().post(url).set(as('admin')).expect(200);
      expect(first.body).toMatchObject({ id: rec.body.id, animalId: animal.id, isArchived: true });
      const again = await api().post(url).set(as('manager')).expect(200);
      expect(again.body.archivedAt).toBe(first.body.archivedAt);
      await api().post(`${base}/${randomUUID()}/archive`).set(as('manager')).expect(404);
      await api()
        .post(`/api/v1/animals/${other.id}/health-records/${rec.body.id}/archive`)
        .set(as('manager'))
        .expect(404);
      expect(await prisma.healthRecord.count({ where: { id: rec.body.id } })).toBe(1);
    });

    it('lets WORKER read records but not write them', async () => {
      await api()
        .post(base)
        .set(as('worker'))
        .send({ diagnosis: 'x', recordDate: '2026-01-01' })
        .expect(403);
    });

    it('rejects future dates, dates before birth and an unknown parent animal', async () => {
      await api()
        .post(base)
        .set(as('manager'))
        .send({ diagnosis: 'x', recordDate: daysFromToday(1) })
        .expect(400);
      await api()
        .post(base)
        .set(as('manager'))
        .send({ diagnosis: 'x', recordDate: '2024-12-31' })
        .expect(400);
      await api()
        .post(`/api/v1/animals/${randomUUID()}/health-records`)
        .set(as('manager'))
        .send({ diagnosis: 'x', recordDate: '2026-01-01' })
        .expect(404);
      await api()
        .get(`/api/v1/animals/${randomUUID()}/health-records`)
        .set(as('worker'))
        .expect(404);
    });

    it('keeps records scoped to their own animal (nested ownership)', async () => {
      const rec = await api()
        .post(base)
        .set(as('manager'))
        .send({ diagnosis: 'Lameness', recordDate: '2026-02-01' })
        .expect(201);
      const foreign = `/api/v1/animals/${other.id}/health-records/${rec.body.id}`;
      await api().patch(foreign).set(as('manager')).send({ notes: 'x' }).expect(404);
      await api().delete(foreign).set(as('manager')).expect(404);
      const otherList = await api()
        .get(`/api/v1/animals/${other.id}/health-records`)
        .set(as('worker'))
        .expect(200);
      expect(otherList.body.total).toBe(0);
    });

    it('does not move the birth date after the first record', async () => {
      await api()
        .patch(`/api/v1/animals/${animal.id}`)
        .set(as('manager'))
        .send({ birthDate: '2026-03-01' })
        .expect(400);
    });

    it('blocks new records for an archived animal but keeps them correctable', async () => {
      const goat = await createAnimal({ tagNumber: 'HR-3', type: 'GOAT' });
      const path = `/api/v1/animals/${goat.id}/health-records`;
      const rec = await api()
        .post(path)
        .set(as('manager'))
        .send({ diagnosis: 'Bloat', recordDate: '2026-03-01' })
        .expect(201);
      await api()
        .patch(`/api/v1/animals/${goat.id}`)
        .set(as('manager'))
        .send({ status: 'DECEASED' })
        .expect(200);
      await api()
        .post(path)
        .set(as('manager'))
        .send({ diagnosis: 'x', recordDate: '2026-03-02' })
        .expect(409);
      await api()
        .patch(`${path}/${rec.body.id}`)
        .set(as('manager'))
        .send({ notes: 'Cause of death' })
        .expect(200);
      const list = await api().get(path).set(as('worker')).expect(200);
      expect(list.body.total).toBe(1);
      await api().delete(`${path}/${rec.body.id}`).set(as('manager')).expect(204);
    });
  });

  it('feeds animal counts into the dashboard report', async () => {
    const res = await api().get('/api/v1/reports/summary').set(as('manager')).expect(200);
    const total = await prisma.animal.count();
    expect(res.body.animals.total).toBe(total);
    expect(res.body.animals.byType).toEqual(
      expect.arrayContaining([{ type: 'COW', count: expect.any(Number) }]),
    );
    expect(res.body.animals.byStatus).toEqual(
      expect.arrayContaining([
        { status: 'SOLD', count: 1 },
        { status: 'DECEASED', count: 1 },
      ]),
    );
  });

  describe('PATCH null validation', () => {
    let animalUrl: string;
    let recordUrl: string;

    beforeAll(async () => {
      const animal = await createAnimal({ tagNumber: 'PATCH-NULL', name: 'Bella' });
      animalUrl = `/api/v1/animals/${animal.id}`;
      const record = await api()
        .post(`${animalUrl}/health-records`)
        .set(as('manager'))
        .send({ diagnosis: 'Check', recordDate: '2024-01-01', treatment: 'Rest', notes: 'Review' })
        .expect(201);
      recordUrl = `${animalUrl}/health-records/${record.body.id}`;
    });

    it.each(['tagNumber', 'type', 'birthDate', 'gender', 'status'])(
      'rejects null animal %s',
      async (field) => {
        await api()
          .patch(animalUrl)
          .set(as('manager'))
          .send({ [field]: null })
          .expect(400);
      },
    );

    it.each(['diagnosis', 'recordDate'])('rejects null health record %s', async (field) => {
      await api()
        .patch(recordUrl)
        .set(as('manager'))
        .send({ [field]: null })
        .expect(400);
    });

    it('clears the animal name with null', async () => {
      const res = await api().patch(animalUrl).set(as('manager')).send({ name: null }).expect(200);
      expect(res.body.name).toBeNull();
    });

    it('clears treatment and notes with null', async () => {
      const res = await api()
        .patch(recordUrl)
        .set(as('manager'))
        .send({ treatment: null, notes: null })
        .expect(200);
      expect(res.body).toMatchObject({ treatment: null, notes: null });
    });
  });

  describe('concurrent animal writes', () => {
    // Queue real HTTP requests in a known order before releasing the parent row.
    async function queue(id: string, first: request.Test, second: request.Test) {
      const pending: Promise<request.Response>[] = [];
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Animal" WHERE id = ${id}::uuid FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM "HealthRecord" WHERE "animalId" = ${id}::uuid FOR UPDATE`;
        for (const write of [first, second]) {
          pending.push(write.then((response) => response));
          const deadline = Date.now() + 2000;
          while (true) {
            const waits = await tx.$queryRaw<{ pid: number }[]>`
              SELECT DISTINCT pid FROM pg_locks WHERE NOT granted AND pid IN (
                SELECT pid FROM pg_locks WHERE relation IN ('"Animal"'::regclass, '"HealthRecord"'::regclass)
              )`;
            if (waits.length === pending.length) break;
            if (Date.now() >= deadline) throw new Error('Animal writes did not overlap');
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
        }
      });
      return (await Promise.all(pending)).map((r) => r.status);
    }

    const patch = (id: string, data: object) =>
      api()
        .patch('/api/v1/animals/' + id)
        .set(as('manager'))
        .send(data);
    const add = (id: string) =>
      api()
        .post('/api/v1/animals/' + id + '/health-records')
        .set(as('manager'))
        .send({ diagnosis: 'Check', recordDate: '2024-01-01' });

    it.each(['SOLD', 'DECEASED'])('rejects new records when %s wins', async (status) => {
      const { id } = await createAnimal({ tagNumber: 'ARCH-' + status });
      expect(await queue(id, patch(id, { status }), add(id))).toEqual([200, 409]);
      expect(await prisma.healthRecord.count({ where: { animalId: id } })).toBe(0);
    });

    it('preserves the first record when archiving second', async () => {
      const { id } = await createAnimal({ tagNumber: 'HISTORY' });
      expect(await queue(id, add(id), patch(id, { status: 'SOLD' }))).toEqual([201, 200]);
      const saved = await prisma.animal.findUniqueOrThrow({ where: { id } });
      expect(saved.status).toBe('SOLD');
      expect(await prisma.healthRecord.count({ where: { animalId: id } })).toBe(1);
    });

    it.each(['record', 'birth'])(
      'keeps birth before the first record with %s first',
      async (winner) => {
        const { id } = await createAnimal({ tagNumber: 'DATE-' + winner });
        const birth = patch(id, { birthDate: '2025-01-01' });
        const record = add(id);
        const recordFirst = winner === 'record';
        const statuses = await queue(
          id,
          recordFirst ? record : birth,
          recordFirst ? birth : record,
        );
        expect(statuses).toEqual(recordFirst ? [201, 400] : [200, 400]);
        const saved = await prisma.animal.findUniqueOrThrow({ where: { id } });
        expect(iso(saved.birthDate)).toBe(recordFirst ? '2023-04-15' : '2025-01-01');
        expect(await prisma.healthRecord.count({ where: { animalId: id } })).toBe(
          recordFirst ? 1 : 0,
        );
      },
    );

    it('validates a record correction against the updated birth date', async () => {
      const { id } = await createAnimal({ tagNumber: 'CORRECT' });
      const record = await prisma.healthRecord.create({
        data: { animalId: id, diagnosis: 'Check', recordDate: new Date('2025-02-01') },
      });
      const correction = api()
        .patch('/api/v1/animals/' + id + '/health-records/' + record.id)
        .set(as('manager'))
        .send({ recordDate: '2024-01-01' });
      expect(await queue(id, patch(id, { birthDate: '2025-01-01' }), correction)).toEqual([
        200, 400,
      ]);
      expect(
        (await prisma.healthRecord.findUniqueOrThrow({ where: { id: record.id } })).recordDate,
      ).toEqual(record.recordDate);
    });

    it('preserves an earlier detail edit when another field changes', async () => {
      const { id } = await createAnimal({ tagNumber: 'DETAILS' });
      expect(
        await queue(id, patch(id, { name: 'Bella' }), patch(id, { tagNumber: 'NEW-TAG' })),
      ).toEqual([200, 200]);
      expect(await prisma.animal.findUniqueOrThrow({ where: { id } })).toMatchObject({
        name: 'Bella',
        tagNumber: 'NEW-TAG',
      });
    });
  });
});
