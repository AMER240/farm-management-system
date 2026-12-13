/**
 * Demo data for local development. Passwords come from SEED_DEMO_PASSWORD;
 * nothing secret is stored in the repository. Idempotent (upserts).
 * NOTE: password hashing / user seeding is owned by BE-02 and may replace the
 * user part below. Until then a scrypt hash is used.
 */
import { InventoryCategory, InventoryUnit, PrismaClient, Role } from '@prisma/client';
import { randomBytes, scryptSync } from 'crypto';

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

async function main(): Promise<void> {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password) throw new Error('SEED_DEMO_PASSWORD is required to seed demo users');

  const users = [
    { email: 'admin@farm.local', fullName: 'Demo Admin', role: Role.ADMIN },
    { email: 'manager@farm.local', fullName: 'Demo Manager', role: Role.MANAGER },
    { email: 'worker@farm.local', fullName: 'Demo Worker', role: Role.WORKER },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: hashPassword(password) },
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
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
