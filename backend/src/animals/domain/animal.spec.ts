import { BadRequestException, ConflictException } from '@nestjs/common';
import { AnimalGender, AnimalStatus, AnimalType } from '@prisma/client';
import { parseDateOnly } from '../../common/validation/date-only';
import { Animal, AnimalProps } from './animal';

const today = parseDateOnly('2026-12-13');

function props(overrides: Partial<AnimalProps> = {}): AnimalProps {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    tagNumber: 'TR-0001',
    name: null,
    type: AnimalType.COW,
    birthDate: parseDateOnly('2024-03-01'),
    gender: AnimalGender.FEMALE,
    status: AnimalStatus.ACTIVE,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

const { ACTIVE, SICK, SOLD, DECEASED } = AnimalStatus;

describe('Animal domain: status transitions', () => {
  it.each([
    [ACTIVE, SICK],
    [SICK, ACTIVE],
    [ACTIVE, SOLD],
    [ACTIVE, DECEASED],
    [SICK, SOLD],
    [SICK, DECEASED],
  ])('allows %s -> %s', (from, to) => {
    const animal = Animal.fromPersistence(props({ status: from }));
    animal.changeStatus(to);
    expect(animal.status).toBe(to);
  });

  it.each([
    [SOLD, ACTIVE],
    [SOLD, SICK],
    [SOLD, DECEASED],
    [DECEASED, ACTIVE],
    [DECEASED, SICK],
    [DECEASED, SOLD],
  ])('rejects %s -> %s because archived statuses are final', (from, to) => {
    const animal = Animal.fromPersistence(props({ status: from }));
    expect(() => animal.changeStatus(to)).toThrow(ConflictException);
    expect(animal.status).toBe(from);
  });

  it('rejects a transition to the current status', () => {
    expect(() => Animal.fromPersistence(props()).changeStatus(ACTIVE)).toThrow(
      'Animal is already ACTIVE',
    );
  });

  it('treats SOLD and DECEASED as archived and blocks new records', () => {
    for (const status of [SOLD, DECEASED]) {
      const animal = Animal.fromPersistence(props({ status }));
      expect(animal.isArchived).toBe(true);
      expect(animal.canReceiveRecords()).toBe(false);
      expect(() => animal.assertCanReceiveRecords()).toThrow(ConflictException);
    }
    for (const status of [ACTIVE, SICK]) {
      expect(Animal.fromPersistence(props({ status })).canReceiveRecords()).toBe(true);
    }
  });

  it('does not leak internal state through snapshots', () => {
    const animal = Animal.fromPersistence(props());
    animal.toSnapshot().status = SOLD;
    expect(animal.status).toBe(ACTIVE);
  });
});

describe('Animal domain: dates and details', () => {
  it('accepts a birth date of today and rejects one in the future', () => {
    expect(() => Animal.assertValidBirthDate(today, today)).not.toThrow();
    expect(() => Animal.assertValidBirthDate(parseDateOnly('2026-12-14'), today)).toThrow(
      BadRequestException,
    );
  });

  it('accepts record dates between birth and today, inclusive', () => {
    const animal = Animal.fromPersistence(props());
    expect(() => animal.assertValidRecordDate(parseDateOnly('2024-03-01'), today)).not.toThrow();
    expect(() => animal.assertValidRecordDate(today, today)).not.toThrow();
    expect(() => animal.assertValidRecordDate(parseDateOnly('2026-12-14'), today)).toThrow(
      'recordDate cannot be in the future',
    );
    expect(() => animal.assertValidRecordDate(parseDateOnly('2024-02-29'), today)).toThrow(
      "recordDate cannot be before the animal's birthDate (2024-03-01)",
    );
  });

  it('updates only the given details', () => {
    const animal = Animal.fromPersistence(props({ name: 'Sarıkız' }));
    animal.updateDetails({ tagNumber: 'TR-0002', name: undefined }, today, null);
    expect(animal.toSnapshot()).toMatchObject({ tagNumber: 'TR-0002', name: 'Sarıkız' });
    animal.updateDetails({ name: null }, today, null);
    expect(animal.toSnapshot().name).toBeNull();
  });

  it('rejects a birth date in the future or after the first record', () => {
    const animal = Animal.fromPersistence(props());
    expect(() =>
      animal.updateDetails({ birthDate: parseDateOnly('2027-01-01') }, today, null),
    ).toThrow(BadRequestException);
    expect(() =>
      animal.updateDetails(
        { birthDate: parseDateOnly('2025-06-02') },
        today,
        parseDateOnly('2025-06-01'),
      ),
    ).toThrow("birthDate cannot be after the animal's first record (2025-06-01)");
    expect(animal.birthDate).toEqual(parseDateOnly('2024-03-01'));
  });

  it('refuses to edit an archived animal', () => {
    const animal = Animal.fromPersistence(props({ status: SOLD }));
    expect(() => animal.updateDetails({ name: 'New' }, today, null)).toThrow(
      'Animal is archived as SOLD and can no longer be changed',
    );
  });
});

describe('Animal type changes and production history', () => {
  const cow = () => Animal.fromPersistence(props({ type: AnimalType.COW }));

  it('fixes the type once production records exist', () => {
    expect(() => cow().updateDetails({ type: AnimalType.CHICKEN }, today, null, true)).toThrow(
      ConflictException,
    );
    expect(() => cow().updateDetails({ type: AnimalType.GOAT }, today, null, true)).toThrow(
      /once production records exist/,
    );
  });

  it('allows the same type, other fields, or any type without production', () => {
    expect(() => cow().updateDetails({ type: AnimalType.COW }, today, null, true)).not.toThrow();
    expect(() => cow().updateDetails({ name: 'Bella' }, today, null, true)).not.toThrow();
    const animal = cow();
    animal.updateDetails({ type: AnimalType.CHICKEN }, today, null, false);
    expect(animal.type).toBe(AnimalType.CHICKEN);
  });
});
