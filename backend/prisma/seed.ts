/**
 * Demo data for local development. Passwords come from SEED_DEMO_PASSWORD;
 * nothing secret is stored in the repository. Idempotent: reference data is upserted and
 * history (records, movements, plantings, tasks) is only added where none exists yet, so a
 * rerun never duplicates rows or overwrites changes made through the API.
 */
import {
  AnimalGender,
  AnimalType,
  InventoryCategory,
  InventoryUnit,
  PlantingStatus,
  Prisma,
  PrismaClient,
  ProductionUnit,
  ProductType,
  Role,
  StockMovementType,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import { hashPassword } from '../src/auth/password';

const prisma = new PrismaClient();

/** UTC calendar day `offset` days from today (negative = past), as stored in @db.Date columns. */
function day(offset: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
}

async function main(): Promise<void> {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password) {
    console.error('SEED_DEMO_PASSWORD is required to seed demo users');
    process.exitCode = 1;
    return;
  }

  const users = [
    { email: 'admin@farm.local', fullName: 'Demo Admin', role: Role.ADMIN },
    { email: 'manager@farm.local', fullName: 'Demo Manager', role: Role.MANAGER },
    { email: 'worker@farm.local', fullName: 'Demo Worker', role: Role.WORKER },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: await hashPassword(password) },
    });
  }

  for (const c of [
    { name: 'Wheat', expectedGrowthDays: 120 },
    { name: 'Corn', expectedGrowthDays: 100 },
    { name: 'Sunflower', expectedGrowthDays: 90 },
  ]) {
    await prisma.cropType.upsert({ where: { name: c.name }, update: {}, create: c });
  }

  for (const f of [
    { name: 'North Field', area: '12.50', location: 'Behind the barn' },
    { name: 'South Field', area: '8.00', location: 'Near the road' },
  ]) {
    await prisma.field.upsert({ where: { name: f.name }, update: {}, create: f });
  }

  for (const i of [
    {
      name: 'Dairy feed mix',
      category: InventoryCategory.FEED,
      unit: InventoryUnit.KG,
      minQuantity: '500',
    },
    {
      name: 'Wheat seed',
      category: InventoryCategory.SEED,
      unit: InventoryUnit.KG,
      minQuantity: '100',
    },
    {
      name: 'Vaccine doses',
      category: InventoryCategory.MEDICINE,
      unit: InventoryUnit.PIECE,
      minQuantity: '10',
    },
  ]) {
    await prisma.inventoryItem.upsert({ where: { name: i.name }, update: {}, create: i });
  }

  for (const a of [
    {
      tagNumber: 'TR-0001',
      name: 'Sarıkız',
      type: AnimalType.COW,
      gender: AnimalGender.FEMALE,
      birthDate: '2022-03-14',
    },
    {
      tagNumber: 'TR-0002',
      name: null,
      type: AnimalType.SHEEP,
      gender: AnimalGender.FEMALE,
      birthDate: '2023-05-02',
    },
    {
      tagNumber: 'TR-0100',
      name: null,
      type: AnimalType.CHICKEN,
      gender: AnimalGender.FEMALE,
      birthDate: '2025-08-20',
    },
  ]) {
    await prisma.animal.upsert({
      where: { tagNumber: a.tagNumber },
      update: {},
      create: { ...a, birthDate: new Date(`${a.birthDate}T00:00:00.000Z`) },
    });
  }

  await seedHistory();
}

async function seedHistory(): Promise<void> {
  const [admin, manager, worker] = await Promise.all(
    ['admin@farm.local', 'manager@farm.local', 'worker@farm.local'].map((email) =>
      prisma.user.findUniqueOrThrow({ where: { email } }),
    ),
  );
  const animal = (tagNumber: string) => prisma.animal.findUniqueOrThrow({ where: { tagNumber } });
  const [cow, sheep, hen] = await Promise.all(['TR-0001', 'TR-0002', 'TR-0100'].map(animal));

  // BE-03 health records
  if (
    (await prisma.healthRecord.count({ where: { animalId: { in: [cow.id, sheep.id] } } })) === 0
  ) {
    await prisma.healthRecord.createMany({
      data: [
        {
          animalId: cow.id,
          diagnosis: 'Routine vaccination',
          treatment: 'Foot-and-mouth vaccine',
          recordDate: day(-30),
        },
        {
          animalId: sheep.id,
          diagnosis: 'Mild lameness',
          treatment: 'Hoof trimming',
          recordDate: day(-10),
          notes: 'Re-check in two weeks',
        },
      ],
    });
  }

  // BE-04 production: one week of milk and eggs
  if (
    (await prisma.productionRecord.count({ where: { animalId: { in: [cow.id, hen.id] } } })) === 0
  ) {
    const week = Array.from({ length: 7 }, (_, i) => -(i + 1));
    await prisma.productionRecord.createMany({
      data: [
        ...week.map((offset, i) => ({
          animalId: cow.id,
          productType: ProductType.MILK,
          unit: ProductionUnit.LITER,
          quantity: (18 + (i % 3) * 0.5).toFixed(1),
          recordDate: day(offset),
        })),
        ...week.map((offset, i) => ({
          animalId: hen.id,
          productType: ProductType.EGGS,
          unit: ProductionUnit.PIECE,
          quantity: String(i % 3 === 0 ? 2 : 1),
          recordDate: day(offset),
        })),
      ],
    });
  }

  // BE-05 plantings and a harvest
  const field = (name: string) => prisma.field.findUniqueOrThrow({ where: { name } });
  const crop = (name: string) => prisma.cropType.findUniqueOrThrow({ where: { name } });
  const [north, south, wheat, corn] = await Promise.all([
    field('North Field'),
    field('South Field'),
    crop('Wheat'),
    crop('Corn'),
  ]);
  if ((await prisma.planting.count({ where: { fieldId: { in: [north.id, south.id] } } })) === 0) {
    await prisma.planting.create({
      data: {
        fieldId: north.id,
        cropTypeId: wheat.id,
        plantingDate: day(-60),
        expectedHarvestDate: day(-60 + wheat.expectedGrowthDays),
        status: PlantingStatus.GROWING,
      },
    });
    await prisma.planting.create({
      data: {
        fieldId: south.id,
        cropTypeId: corn.id,
        plantingDate: day(-200),
        expectedHarvestDate: day(-200 + corn.expectedGrowthDays),
        status: PlantingStatus.HARVESTED,
        harvests: { create: { quantity: '5400.5', harvestDate: day(-15) } },
      },
    });
  }

  // BE-06 stock movements (ledger + balance). Wheat seed stays below its minimum -> low-stock alert.
  const stock: [string, [StockMovementType, string, string][]][] = [
    [
      'Dairy feed mix',
      [
        [StockMovementType.IN, '1200', 'Initial purchase'],
        [StockMovementType.OUT, '300', 'Weekly feeding'],
      ],
    ],
    ['Wheat seed', [[StockMovementType.IN, '80', 'Initial purchase']]],
    ['Vaccine doses', [[StockMovementType.IN, '25', 'Veterinary delivery']]],
  ];
  for (const [name, movements] of stock) {
    const item = await prisma.inventoryItem.findUniqueOrThrow({ where: { name } });
    if ((await prisma.stockMovement.count({ where: { itemId: item.id } })) > 0) continue;
    await prisma.$transaction(async (tx) => {
      let balance = new Prisma.Decimal(item.currentQuantity);
      for (const [type, quantity, reason] of movements) {
        balance = type === StockMovementType.IN ? balance.add(quantity) : balance.sub(quantity);
        await tx.stockMovement.create({
          data: {
            itemId: item.id,
            type,
            quantity,
            reason,
            balanceAfter: balance,
            createdById: manager.id,
          },
        });
      }
      await tx.inventoryItem.update({ where: { id: item.id }, data: { currentQuantity: balance } });
    });
  }

  // BE-07 tasks for the demo worker
  if ((await prisma.task.count({ where: { assignedToId: worker.id } })) === 0) {
    await prisma.task.create({
      data: {
        title: 'Feed the dairy cows',
        description: 'Use the dairy feed mix, 25 kg per animal',
        assignedToId: worker.id,
        createdById: manager.id,
        priority: TaskPriority.HIGH,
        dueDate: day(1),
      },
    });
    await prisma.task.create({
      data: {
        title: 'Check North Field irrigation',
        assignedToId: worker.id,
        createdById: manager.id,
        status: TaskStatus.IN_PROGRESS,
        dueDate: day(3),
        comments: { create: { userId: worker.id, content: 'Started with the east line.' } },
      },
    });
    await prisma.task.create({
      data: {
        title: 'Clean the chicken coop',
        assignedToId: worker.id,
        createdById: admin.id,
        status: TaskStatus.DONE,
        priority: TaskPriority.LOW,
        dueDate: day(-2),
        completedAt: day(-2),
      },
    });
  }
}

main()
  .catch(() => {
    console.error('Unable to seed demo data');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
