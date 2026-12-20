import {
  allowedStatusChanges,
  canReceiveRecords,
  isArchivedStatus,
  productOf,
} from "@/lib/animal-rules";
import { todayUtc } from "@/lib/format";
import type {
  Animal,
  AnimalInput,
  AnimalStatus,
  HealthRecordInput,
  ProductionRecordInput,
} from "@/types/animals";
import { animals, healthRecords, productionRecords } from "./fixtures";
import { MockError } from "./mock-error";

// Rules of BE-03 and BE-04, as in docs/api/animals.md and docs/api/production.md.

interface WriteRequest {
  params: string[];
  body: unknown;
}

function findAnimal(id: string): Animal {
  const animal = animals.find((a) => a.id === id);
  if (!animal) throw new MockError(404, "Animal not found");
  return animal;
}

function assertNotFuture(field: string, date: string | undefined) {
  if (date && date > todayUtc()) throw new MockError(400, `${field} cannot be in the future`);
}

/** Tags are trimmed and stored upper-case, so "tr-1" and "TR-1" clash. */
function normalizeTag(tagNumber: string | undefined): string | undefined {
  return tagNumber?.trim().toUpperCase();
}

function assertTagIsFree(tagNumber: string | undefined, exceptId?: string) {
  if (animals.some((a) => a.tagNumber === tagNumber && a.id !== exceptId)) {
    throw new MockError(409, `An animal with tag "${tagNumber}" already exists`);
  }
}

function assertNotArchived(animal: Animal) {
  if (animal.isArchived) {
    throw new MockError(409, `Animal is archived as ${animal.status} and cannot be changed`);
  }
}

function assertRecordDate(animal: Animal, date: string | undefined) {
  assertNotFuture("recordDate", date);
  if (date && date < animal.birthDate) {
    throw new MockError(400, "recordDate cannot be before the animal's birthDate");
  }
}

export function createAnimal({ body }: WriteRequest): Animal {
  const input = { ...(body as AnimalInput) };
  input.tagNumber = normalizeTag(input.tagNumber)!;
  assertTagIsFree(input.tagNumber);
  assertNotFuture("birthDate", input.birthDate);
  const now = new Date().toISOString();
  const animal: Animal = {
    ...input,
    id: crypto.randomUUID(),
    status: "ACTIVE",
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  };
  animals.push(animal);
  return animal;
}

export function updateAnimal({ params: [id], body }: WriteRequest): Animal {
  const animal = findAnimal(id);
  const changes = { ...(body as Partial<AnimalInput & { status: AnimalStatus }>) };
  if (changes.status === animal.status) delete changes.status; // No-op, as in the backend.
  if (Object.keys(changes).length === 0) return animal;
  assertNotArchived(animal);
  if (changes.status && !allowedStatusChanges(animal.status).includes(changes.status)) {
    throw new MockError(409, `Status cannot change from ${animal.status} to ${changes.status}`);
  }
  if (changes.tagNumber !== undefined) changes.tagNumber = normalizeTag(changes.tagNumber);
  assertTagIsFree(changes.tagNumber, id);
  assertNotFuture("birthDate", changes.birthDate);
  const status = changes.status ?? animal.status;
  const updated: Animal = {
    ...animal,
    ...changes,
    isArchived: isArchivedStatus(status),
    updatedAt: new Date().toISOString(),
  };
  animals[animals.indexOf(animal)] = updated;
  return updated;
}

interface StoredRecord {
  id: string;
  animalId: string;
  recordDate: string;
}

/**
 * Create, update and delete for one kind of record. Archived animals get no new
 * records but their records can still be corrected. `check` holds the other rules.
 */
function recordWrites<T extends StoredRecord, I extends { recordDate: string }>(
  records: T[],
  check: (animal: Animal, input: Partial<I>, isNew: boolean) => void = () => {},
  /** Fields the backend adds to a new record, such as timestamps. */
  extraFields: () => Partial<T> = () => ({}),
) {
  // Newest first, as the backend lists them.
  const sort = () => records.sort((a, b) => b.recordDate.localeCompare(a.recordDate));
  const findIndex = (animalId: string, recordId: string) => {
    const index = records.findIndex((r) => r.id === recordId && r.animalId === animalId);
    if (index === -1) throw new MockError(404, "Record not found");
    return index;
  };
  return {
    create({ params: [animalId], body }: WriteRequest): T {
      const input = body as I;
      const animal = findAnimal(animalId);
      if (!canReceiveRecords(animal)) {
        throw new MockError(409, `A ${animal.status} animal cannot get new records`);
      }
      assertRecordDate(animal, input.recordDate);
      check(animal, input, true);
      const record = {
        ...input,
        ...extraFields(),
        id: crypto.randomUUID(),
        animalId,
      } as unknown as T;
      records.push(record);
      sort();
      return record;
    },
    update({ params: [animalId, recordId], body }: WriteRequest): T {
      const index = findIndex(animalId, recordId);
      const input = body as Partial<I>;
      const animal = findAnimal(animalId);
      assertRecordDate(animal, input.recordDate);
      check(animal, input, false);
      const record = { ...records[index], ...input };
      records[index] = record;
      sort();
      return record;
    },
    remove({ params: [animalId, recordId] }: WriteRequest): void {
      records.splice(findIndex(animalId, recordId), 1);
    },
    findIndex,
  };
}

type StoredHealthRecord = (typeof healthRecords)[number];

const baseHealthWrites = recordWrites<StoredHealthRecord, HealthRecordInput>(
  healthRecords,
  undefined,
  () => {
    const now = new Date().toISOString();
    return { isArchived: false, archivedAt: null, createdAt: now, updatedAt: now };
  },
);

/**
 * Health records are archived, never deleted (BE-10). Archiving is idempotent and
 * also works for SOLD or DECEASED animals; the first archivedAt is kept.
 */
function setHealthArchived(isArchived: boolean) {
  return ({ params: [animalId, recordId] }: WriteRequest): StoredHealthRecord => {
    const index = baseHealthWrites.findIndex(animalId, recordId);
    const record = healthRecords[index];
    if (record.isArchived === isArchived) return record;
    const now = new Date().toISOString();
    const updated = { ...record, isArchived, archivedAt: isArchived ? now : null, updatedAt: now };
    healthRecords[index] = updated;
    return updated;
  };
}

export const healthWrites = {
  create: baseHealthWrites.create,
  update: baseHealthWrites.update,
  archive: setHealthArchived(true),
  restore: setHealthArchived(false),
  /** Deprecated DELETE: archives the record and answers 204. */
  remove: (request: WriteRequest): void => {
    setHealthArchived(true)(request);
  },
};

export const productionWrites = recordWrites<
  (typeof productionRecords)[number],
  ProductionRecordInput
>(productionRecords, (animal, input) => {
  if (input.productType && input.productType !== productOf[animal.type].productType) {
    throw new MockError(400, `${animal.type} does not produce ${input.productType}`);
  }
});
