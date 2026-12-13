/**
 * Demo data for local development. Passwords come from SEED_DEMO_PASSWORD;
 * nothing secret is stored in the repository. Idempotent (upserts).
 */
import {
  AnimalGender,
  AnimalType,
  InventoryCategory,
  InventoryUnit,
  PrismaClient,
  Role,
} from '@prisma/client';
import { hashPassword } from '../src/auth/password';

const prisma = new PrismaClient();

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
}

main()
  .catch(() => {
    console.error('Unable to seed demo data');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
