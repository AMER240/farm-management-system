/**
 * BE-04 animal production against a real PostgreSQL database.
 * Truncates the animal, production and user tables; see the backend README.
 */
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AnimalStatus, AnimalType, Role } from '@prisma/client';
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

describe('BE-04 animal production (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tokens: Record<'admin' | 'manager' | 'worker', string> = {} as never;
  const animals: Record<'cow' | 'goat' | 'chicken' | 'soldCow' | 'deadHen', string> = {} as never;

  const api = () => request(app.getHttpServer());
  const as = (who: keyof typeof tokens) => ({ Authorization: `Bearer ${tokens[who]}` });
  const path = (animal: keyof typeof animals, rest = '') =>
    `/api/v1/animals/${animals[animal]}/production-records${rest}`;

  async function truncate(): Promise<void> {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "ProductionRecord","HealthRecord","Animal","User" CASCADE',
    );
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    const jwt = app.get(JwtService);
    await truncate();

    for (const [key, role] of [
      ['admin', Role.ADMIN],
      ['manager', Role.MANAGER],
      ['worker', Role.WORKER],
    ] as const) {
      const u = await prisma.user.create({
        data: { email: `${key}@prod.test`, fullName: key, passwordHash: 'x', role },
      });
      tokens[key] = await jwt.signAsync({ sub: u.id, role });
    }

    const specs = [
      ['cow', AnimalType.COW, AnimalStatus.ACTIVE],
      ['goat', AnimalType.GOAT, AnimalStatus.SICK],
      ['chicken', AnimalType.CHICKEN, AnimalStatus.ACTIVE],
      ['soldCow', AnimalType.COW, AnimalStatus.SOLD],
      ['deadHen', AnimalType.CHICKEN, AnimalStatus.DECEASED],
    ] as const;
    for (const [key, type, status] of specs) {
      const a = await prisma.animal.create({
        data: {
          tagNumber: `TAG-${key}`,
          type,
          status,
          gender: 'FEMALE',
          birthDate: new Date('2024-01-01T00:00:00.000Z'),
        },
      });
      animals[key] = a.id;
    }
  });

  afterAll(async () => {
    if (!app) return;
    await truncate();
    await app.close();
  });

  it('lets managers write and workers only read', async () => {
    const body = { productType: 'MILK', quantity: '12.5', recordDate: daysAgo(1) };
    await api().post(path('cow')).set(as('worker')).send(body).expect(403);
    await api().get(path('cow')).expect(401);

    const created = await api().post(path('cow')).set(as('manager')).send(body).expect(201);
    expect(created.body).toEqual({
      id: expect.any(String),
      animalId: animals.cow,
      productType: 'MILK',
      quantity: '12.5',
      unit: 'LITER',
      recordDate: daysAgo(1),
      notes: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });

    const list = await api().get(path('cow')).set(as('worker')).expect(200);
    expect(list.body).toMatchObject({ total: 1, page: 1, limit: 20 });
    await api()
      .patch(path('cow', `/${created.body.id}`))
      .set(as('worker'))
      .send({})
      .expect(403);
    await api()
      .delete(path('cow', `/${created.body.id}`))
      .set(as('worker'))
      .expect(403);
  });

  it('enforces product, species, unit and quantity rules', async () => {
    const post = (animal: keyof typeof animals, body: object) =>
      api()
        .post(path(animal))
        .set(as('admin'))
        .send({ recordDate: daysAgo(0), ...body });

    await post('goat', { productType: 'MILK', quantity: 3.25, unit: 'LITER' }).expect(201);
    await post('chicken', { productType: 'EGGS', quantity: '6' }).expect(201);
    await post('chicken', { productType: 'MILK', quantity: '1' }).expect(400);
    await post('cow', { productType: 'EGGS', quantity: '1' }).expect(400);
    await post('chicken', { productType: 'EGGS', quantity: '1.5' }).expect(400);
    await post('chicken', { productType: 'EGGS', quantity: '2', unit: 'LITER' }).expect(400);
    await post('cow', { productType: 'MILK', quantity: '0' }).expect(400);
    await post('cow', { productType: 'MILK', quantity: '-1' }).expect(400);
    await post('cow', { productType: 'MILK', quantity: '1.0001' }).expect(400);
    await post('cow', { productType: 'MILK', quantity: '1', recordDate: daysAgo(-1) }).expect(400);
    await post('cow', { productType: 'MILK', quantity: '1', recordDate: '2023-12-31' }).expect(400);
    await post('cow', { productType: 'MILK', quantity: '1', recordDate: '2026-02-30' }).expect(400);
  });

  it('rejects new production for sold or deceased animals with 409', async () => {
    await api()
      .post(path('soldCow'))
      .set(as('admin'))
      .send({ productType: 'MILK', quantity: '1', recordDate: daysAgo(0) })
      .expect(409);
    await api()
      .post(path('deadHen'))
      .set(as('admin'))
      .send({ productType: 'EGGS', quantity: '1', recordDate: daysAgo(0) })
      .expect(409);
  });

  it('404s for unknown animals and records of another animal', async () => {
    await api()
      .get(`/api/v1/animals/${randomUUID()}/production-records`)
      .set(as('worker'))
      .expect(404);
    await api().get('/api/v1/animals/not-a-uuid/production-records').set(as('worker')).expect(400);
    const goatRecords = await api().get(path('goat')).set(as('worker')).expect(200);
    const goatRecordId = goatRecords.body.items[0].id as string;
    await api()
      .get(path('cow', `/${goatRecordId}`))
      .set(as('worker'))
      .expect(404);
    await api()
      .patch(path('cow', `/${goatRecordId}`))
      .set(as('admin'))
      .send({ quantity: '1' })
      .expect(404);
    await api()
      .delete(path('cow', `/${goatRecordId}`))
      .set(as('admin'))
      .expect(404);
  });

  it('updates, re-validates and deletes a record', async () => {
    const created = await api()
      .post(path('chicken'))
      .set(as('manager'))
      .send({ productType: 'EGGS', quantity: '4', recordDate: daysAgo(2), notes: 'coop A' })
      .expect(201);
    const one = path('chicken', `/${created.body.id}`);

    await api().patch(one).set(as('manager')).send({ quantity: '4.5' }).expect(400);
    await api().patch(one).set(as('manager')).send({ productType: 'MILK' }).expect(400);
    await api()
      .patch(one)
      .set(as('manager'))
      .send({ recordDate: daysAgo(-2) })
      .expect(400);
    const updated = await api()
      .patch(one)
      .set(as('manager'))
      .send({ quantity: '5', notes: null })
      .expect(200);
    expect(updated.body).toMatchObject({ quantity: '5', unit: 'PIECE', notes: null });

    await api().delete(one).set(as('manager')).expect(204);
    await api().get(one).set(as('worker')).expect(404);
  });

  it('allows corrections on records of an animal that was sold later', async () => {
    const created = await api()
      .post(path('cow'))
      .set(as('admin'))
      .send({ productType: 'MILK', quantity: '8', recordDate: daysAgo(3) })
      .expect(201);
    await prisma.animal.update({ where: { id: animals.cow }, data: { status: 'SOLD' } });
    try {
      await api()
        .patch(path('cow', `/${created.body.id}`))
        .set(as('admin'))
        .send({ quantity: '7.75' })
        .expect(200);
      await api()
        .post(path('cow'))
        .set(as('admin'))
        .send({ productType: 'MILK', quantity: '1', recordDate: daysAgo(0) })
        .expect(409);
    } finally {
      await prisma.animal.update({ where: { id: animals.cow }, data: { status: 'ACTIVE' } });
    }
  });

  it('filters and paginates newest first', async () => {
    const res = await api()
      .get(path('cow', `?limit=1&from=${daysAgo(3)}&to=${daysAgo(0)}&productType=MILK`))
      .set(as('worker'))
      .expect(200);
    expect(res.body).toMatchObject({ total: 2, page: 1, limit: 1 });
    expect(res.body.items[0].recordDate).toBe(daysAgo(1));
    await api().get(path('cow', '?limit=101')).set(as('worker')).expect(400);
  });

  it('summarises one animal per product and unit', async () => {
    const res = await api().get(path('cow', '/summary')).set(as('worker')).expect(200);
    expect(res.body).toEqual({
      animalId: animals.cow,
      totals: [{ productType: 'MILK', unit: 'LITER', quantity: '20.25', records: 2 }],
    });
  });

  it('has database CHECK constraints as a last line of defence', async () => {
    const insert = (productType: 'MILK' | 'EGGS', unit: 'LITER' | 'PIECE', quantity: string) =>
      prisma.productionRecord.create({
        data: {
          animalId: animals.chicken,
          productType,
          unit,
          quantity,
          recordDate: new Date(`${daysAgo(0)}T00:00:00.000Z`),
        },
      });
    await expect(insert('EGGS', 'LITER', '1')).rejects.toThrow(/unit_matches_product/);
    await expect(insert('EGGS', 'PIECE', '1.5')).rejects.toThrow(/eggs_whole/);
    await expect(insert('MILK', 'LITER', '0')).rejects.toThrow(/quantity_positive/);
  });

  it('feeds the BE-08 reports without mixing units', async () => {
    const range = `from=${daysAgo(3)}&to=${daysAgo(0)}`;
    const summary = await api().get(`/api/v1/reports/summary?${range}`).set(as('manager'));
    expect(summary.status).toBe(200);
    expect(summary.body.production.totals).toEqual([
      { product: 'EGGS', unit: 'PIECE', quantity: '6' },
      { product: 'MILK', unit: 'LITER', quantity: '23.5' },
    ]);

    const daily = await api().get(`/api/v1/reports/production?${range}`).set(as('manager'));
    expect(daily.status).toBe(200);
    const milk = daily.body.series.find((s: { product: string }) => s.product === 'MILK');
    expect(milk).toMatchObject({ unit: 'LITER', total: '23.5' });
    expect(milk.points).toContainEqual({ date: daysAgo(3), quantity: '7.75' });
  });
  describe('concurrent writes on the parent animal (BE-03 row lock)', () => {
    let seq = 0;
    async function freshAnimal(type: AnimalType = AnimalType.COW): Promise<string> {
      const a = await prisma.animal.create({
        data: {
          tagNumber: `RACE-${++seq}`,
          type,
          gender: 'FEMALE',
          birthDate: new Date('2024-01-01T00:00:00.000Z'),
        },
      });
      return a.id;
    }

    // Holds the animal row lock, queues real HTTP requests in a known order
    // (each one is seen waiting on the lock), then releases them.
    async function queue(id: string, ...writes: request.Test[]): Promise<number[]> {
      const pending: Promise<request.Response>[] = [];
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Animal" WHERE id = ${id}::uuid FOR UPDATE`;
        for (const write of writes) {
          pending.push(write.then((response) => response));
          const deadline = Date.now() + 2000;
          while (true) {
            const waits = await tx.$queryRaw<{ pid: number }[]>`
              SELECT DISTINCT pid FROM pg_locks WHERE NOT granted AND pid IN (
                SELECT pid FROM pg_locks WHERE relation = '"Animal"'::regclass
              )`;
            if (waits.length === pending.length) break;
            if (Date.now() >= deadline) throw new Error('Writes did not wait on the animal lock');
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
        }
      });
      return (await Promise.all(pending)).map((r) => r.status);
    }

    const patchAnimal = (id: string, data: object) =>
      api().patch(`/api/v1/animals/${id}`).set(as('manager')).send(data);
    const addMilk = (id: string, recordDate = '2024-06-01') =>
      api()
        .post(`/api/v1/animals/${id}/production-records`)
        .set(as('manager'))
        .send({ productType: 'MILK', quantity: '5', recordDate });
    const count = (animalId: string) => prisma.productionRecord.count({ where: { animalId } });

    it.each(['SOLD', 'DECEASED'])('rejects a create queued behind a %s archive', async (status) => {
      const id = await freshAnimal();
      expect(await queue(id, patchAnimal(id, { status }), addMilk(id))).toEqual([200, 409]);
      expect(await prisma.animal.findUniqueOrThrow({ where: { id } })).toMatchObject({ status });
      expect(await count(id)).toBe(0);
    });

    it.each(['SOLD', 'DECEASED'])(
      'keeps, corrects and deletes production created before %s',
      async (status) => {
        const id = await freshAnimal();
        expect(await queue(id, addMilk(id), patchAnimal(id, { status }))).toEqual([201, 200]);
        expect(await prisma.animal.findUniqueOrThrow({ where: { id } })).toMatchObject({ status });
        const [rec] = await prisma.productionRecord.findMany({ where: { animalId: id } });
        expect(rec.quantity.toString()).toBe('5');
        const one = `/api/v1/animals/${id}/production-records/${rec.id}`;
        await api().patch(one).set(as('manager')).send({ quantity: '4.5' }).expect(200);
        const corrected = await prisma.productionRecord.findUniqueOrThrow({
          where: { id: rec.id },
        });
        expect(corrected.quantity.toString()).toBe('4.5');
        await api().delete(one).set(as('manager')).expect(204);
        expect(await count(id)).toBe(0);
      },
    );

    it.each(['record', 'birth'])(
      'keeps birthDate on or before the first production with %s first',
      async (winner) => {
        const id = await freshAnimal();
        const birth = patchAnimal(id, { birthDate: '2025-01-01' });
        const record = addMilk(id, '2024-06-01');
        const recordFirst = winner === 'record';
        const statuses = await queue(id, ...(recordFirst ? [record, birth] : [birth, record]));
        expect(statuses).toEqual(recordFirst ? [201, 400] : [200, 400]);
        const saved = await prisma.animal.findUniqueOrThrow({ where: { id } });
        expect(iso(saved.birthDate)).toBe(recordFirst ? '2024-01-01' : '2025-01-01');
        expect(await count(id)).toBe(recordFirst ? 1 : 0);
      },
    );

    it.each(['correction', 'birth'])(
      'serializes a record date correction with %s first',
      async (winner) => {
        const id = await freshAnimal();
        const { body: rec } = await addMilk(id, '2025-02-01').expect(201);
        const correction = api()
          .patch(`/api/v1/animals/${id}/production-records/${rec.id}`)
          .set(as('manager'))
          .send({ recordDate: '2024-06-01' });
        const birth = patchAnimal(id, { birthDate: '2025-01-01' });
        const correctionFirst = winner === 'correction';
        expect(
          await queue(id, ...(correctionFirst ? [correction, birth] : [birth, correction])),
        ).toEqual([200, 400]);
        const animal = await prisma.animal.findUniqueOrThrow({ where: { id } });
        const saved = await prisma.productionRecord.findUniqueOrThrow({ where: { id: rec.id } });
        expect(iso(animal.birthDate)).toBe(correctionFirst ? '2024-01-01' : '2025-01-01');
        expect(iso(saved.recordDate)).toBe(correctionFirst ? '2024-06-01' : '2025-02-01');
      },
    );

    it.each(['delete', 'birth'])(
      'checks the earliest remaining date with %s first',
      async (winner) => {
        const id = await freshAnimal();
        const { body: rec } = await addMilk(id).expect(201);
        const remove = api()
          .delete(`/api/v1/animals/${id}/production-records/${rec.id}`)
          .set(as('manager'));
        const birth = patchAnimal(id, { birthDate: '2025-01-01' });
        const deleteFirst = winner === 'delete';
        const statuses = await queue(id, ...(deleteFirst ? [remove, birth] : [birth, remove]));
        expect(statuses).toEqual(deleteFirst ? [204, 200] : [400, 204]);
        expect(await count(id)).toBe(0);
        const animal = await prisma.animal.findUniqueOrThrow({ where: { id } });
        expect(iso(animal.birthDate)).toBe(deleteFirst ? '2025-01-01' : '2024-01-01');
      },
    );

    it.each(['health', 'production'])(
      'uses the earlier of both histories when %s is first',
      async (first) => {
        const id = await freshAnimal();
        const early = '2024-03-01';
        const late = '2024-06-01';
        await addMilk(id, first === 'production' ? early : late).expect(201);
        await api()
          .post(`/api/v1/animals/${id}/health-records`)
          .set(as('manager'))
          .send({ diagnosis: 'Check', recordDate: first === 'health' ? early : late })
          .expect(201);
        await patchAnimal(id, { birthDate: early }).expect(200);
        await patchAnimal(id, { birthDate: late }).expect(400);
        const saved = await prisma.animal.findUniqueOrThrow({ where: { id } });
        expect(iso(saved.birthDate)).toBe(early);
      },
    );

    it.each([AnimalType.CHICKEN, AnimalType.GOAT, AnimalType.SHEEP])(
      'fixes a COW with milk history: changing type to %s gets 409',
      async (type) => {
        const id = await freshAnimal(AnimalType.COW);
        await addMilk(id).expect(201);
        const res = await patchAnimal(id, { type }).expect(409);
        expect(res.body.message).toMatch(/once production records exist/);
        const saved = await prisma.animal.findUniqueOrThrow({ where: { id } });
        expect(saved.type).toBe('COW');
        await patchAnimal(id, { type: 'COW', name: 'Bella' }).expect(200);
      },
    );

    it('rejects a chicken-to-cow change atomically when eggs exist', async () => {
      const id = await freshAnimal(AnimalType.CHICKEN);
      await api()
        .post(`/api/v1/animals/${id}/production-records`)
        .set(as('manager'))
        .send({ productType: 'EGGS', quantity: '3', recordDate: '2024-03-01' })
        .expect(201);

      await patchAnimal(id, { name: 'Poppy' }).expect(200);
      await patchAnimal(id, { type: 'COW', name: 'Rejected' }).expect(409);
      const saved = await prisma.animal.findUniqueOrThrow({ where: { id } });
      expect(saved).toMatchObject({ type: 'CHICKEN', name: 'Poppy' });
      const records = await prisma.productionRecord.findMany({ where: { animalId: id } });
      expect(records).toMatchObject([{ productType: 'EGGS' }]);
    });

    it('allows a type change while the animal has no production (health only)', async () => {
      const id = await freshAnimal(AnimalType.COW);
      await api()
        .post(`/api/v1/animals/${id}/health-records`)
        .set(as('manager'))
        .send({ diagnosis: 'Check', recordDate: '2024-06-01' })
        .expect(201);
      await patchAnimal(id, { type: 'CHICKEN' }).expect(200);
      const saved = await prisma.animal.findUniqueOrThrow({ where: { id } });
      expect(saved.type).toBe('CHICKEN');
      expect(await prisma.healthRecord.count({ where: { animalId: id } })).toBe(1);
    });

    it.each(['production', 'type'])(
      'keeps species and production consistent with %s first',
      async (winner) => {
        const id = await freshAnimal(AnimalType.COW);
        const productionFirst = winner === 'production';
        const statuses = await queue(
          id,
          ...(productionFirst
            ? [addMilk(id), patchAnimal(id, { type: 'CHICKEN' })]
            : [patchAnimal(id, { type: 'CHICKEN' }), addMilk(id)]),
        );
        // Production first: the type is then fixed (409). Type first: a chicken
        // cannot produce milk (400).
        expect(statuses).toEqual(productionFirst ? [201, 409] : [200, 400]);
        const saved = await prisma.animal.findUniqueOrThrow({ where: { id } });
        expect(saved.type).toBe(productionFirst ? 'COW' : 'CHICKEN');
        expect(await count(id)).toBe(productionFirst ? 1 : 0);
      },
    );

    it('rejects moving birthDate after an existing production record', async () => {
      const id = await freshAnimal(AnimalType.CHICKEN);
      await api()
        .post(`/api/v1/animals/${id}/production-records`)
        .set(as('manager'))
        .send({ productType: 'EGGS', quantity: '3', recordDate: '2024-03-01' })
        .expect(201);
      const res = await patchAnimal(id, { birthDate: '2024-03-02' }).expect(400);
      expect(res.body.message).toMatch(/first record \(2024-03-01\)/);
      await patchAnimal(id, { birthDate: '2024-03-01' }).expect(200);
    });
  });
});
