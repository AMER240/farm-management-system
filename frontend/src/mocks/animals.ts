import { canProduce, productOf } from "@/lib/animal-rules";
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

// Rules of issues #3 and #4. The messages are invented, because BE-03 and BE-04
// do not exist yet.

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

function assertTagIsFree(tagNumber: string | undefined, exceptId?: string) {
  if (animals.some((a) => a.tagNumber === tagNumber && a.id !== exceptId)) {
    throw new MockError(409, `An animal with tag "${tagNumber}" already exists`);
  }
}

export function createAnimal({ body }: WriteRequest): Animal {
  const input = body as AnimalInput;
  assertTagIsFree(input.tagNumber);
  assertNotFuture("birthDate", input.birthDate);
  const now = new Date().toISOString();
  const animal: Animal = {
    ...input,
    id: crypto.randomUUID(),
    status: "ACTIVE",
    createdAt: now,
    updatedAt: now,
  };
  animals.push(animal);
  return animal;
}

export function updateAnimal({ params: [id], body }: WriteRequest): Animal {
  const animal = findAnimal(id);
  const changes = body as Partial<AnimalInput & { status: AnimalStatus }>;
  assertTagIsFree(changes.tagNumber, id);
  assertNotFuture("birthDate", changes.birthDate);
  const updated = { ...animal, ...changes, updatedAt: new Date().toISOString() };
  animals[animals.indexOf(animal)] = updated;
  return updated;
}

interface StoredRecord {
  id: string;
  animalId: string;
  recordDate: string;
}

/** Create, update and delete for one kind of record. `check` holds rules beyond the date. */
function recordWrites<T extends StoredRecord, I extends { recordDate: string }>(
  records: T[],
  check: (animal: Animal, input: Partial<I>, isNew: boolean) => void = () => {},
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
      assertNotFuture("recordDate", input.recordDate);
      check(findAnimal(animalId), input, true);
      const record = { ...input, id: crypto.randomUUID(), animalId } as unknown as T;
      records.push(record);
      sort();
      return record;
    },
    update({ params: [animalId, recordId], body }: WriteRequest): T {
      const index = findIndex(animalId, recordId);
      const input = body as Partial<I>;
      assertNotFuture("recordDate", input.recordDate);
      check(findAnimal(animalId), input, false);
      const record = { ...records[index], ...input };
      records[index] = record;
      sort();
      return record;
    },
    remove({ params: [animalId, recordId] }: WriteRequest): void {
      records.splice(findIndex(animalId, recordId), 1);
    },
  };
}

export const healthWrites = recordWrites<(typeof healthRecords)[number], HealthRecordInput>(
  healthRecords,
);

export const productionWrites = recordWrites<
  (typeof productionRecords)[number],
  ProductionRecordInput
>(productionRecords, (animal, input, isNew) => {
  if (isNew && !canProduce(animal)) {
    throw new MockError(409, `A ${animal.status} animal cannot have new production records`);
  }
  if (input.productType && input.productType !== productOf[animal.type].productType) {
    throw new MockError(400, `${animal.type} does not produce ${input.productType}`);
  }
});
