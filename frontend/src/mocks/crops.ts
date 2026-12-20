import {
  allowedPlantingStatusOptions,
  FIELD_AREA_MAX_INTEGER_DIGITS,
  FIELD_AREA_MAX_SCALE,
  HARVEST_QTY_MAX_INTEGER_DIGITS,
  HARVEST_QTY_MAX_SCALE,
  isActivePlantingStatus,
  MAX_GROWTH_DAYS,
  validatePositiveDecimal,
} from "@/lib/crop-rules";
import { addDaysUtc, addDecimalStrings, todayUtc } from "@/lib/format";
import { isManager } from "@/lib/navigation";
import type {
  CreateCropTypeInput,
  CreateFieldInput,
  CreateHarvestInput,
  CreatePlantingInput,
  CropType,
  Field,
  Harvest,
  Planting,
  UpdateCropTypeInput,
  UpdateFieldInput,
  UpdatePlantingInput,
} from "@/types/crops";
import type { User } from "@/types/users";
import * as fixtures from "./fixtures";
import { MockError } from "./mock-error";

export interface CropMockRequest {
  params: string[];
  query: URLSearchParams;
  body: unknown;
  user: User | null;
}

const clone = <T>(items: T[]): T[] => items.map((item) => structuredClone(item));

let mockFields: Field[] = clone(fixtures.fields);
let mockCropTypes: CropType[] = clone(fixtures.cropTypes);
let mockPlantings: Planting[] = clone(fixtures.plantings);
let mockHarvests: Harvest[] = clone(fixtures.harvests);

/** Restores in-memory crop fixtures to their initial state (used by tests). */
export function resetCropsMocks(): void {
  mockFields = clone(fixtures.fields);
  mockCropTypes = clone(fixtures.cropTypes);
  mockPlantings = clone(fixtures.plantings);
  mockHarvests = clone(fixtures.harvests);
}

export const getMockFields = (): Field[] => mockFields;
export const getMockCropTypes = (): CropType[] => mockCropTypes;
export const getMockPlantings = (): Planting[] => mockPlantings;
export const getMockHarvests = (): Harvest[] => mockHarvests;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const equalsName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("tr") === b.trim().toLocaleLowerCase("tr");

function assertCanWrite(user: User | null): void {
  // Enforce ADMIN/MANAGER write access whenever a user is signed in.
  if (user && !isManager(user.role)) {
    throw new MockError(403, "Forbidden resource");
  }
}

function syncFieldActivePlanting(fieldId: string): void {
  const field = mockFields.find((f) => f.id === fieldId);
  if (!field) return;
  const active = mockPlantings.find(
    (p) => p.field.id === fieldId && isActivePlantingStatus(p.status),
  );
  field.activePlanting = active
    ? {
        id: active.id,
        cropTypeName: active.cropType.name,
        status: active.status,
        plantingDate: active.plantingDate,
        expectedHarvestDate: active.expectedHarvestDate,
      }
    : null;
}

function previousCycleBound(fieldId: string, excludePlantingId?: string): string | null {
  let bound: string | null = null;
  for (const planting of mockPlantings) {
    if (planting.field.id !== fieldId || planting.id === excludePlantingId) continue;
    if (planting.status === "CANCELLED") continue;
    if (!bound || planting.plantingDate > bound) bound = planting.plantingDate;
    for (const harvest of mockHarvests) {
      if (harvest.plantingId === planting.id && (!bound || harvest.harvestDate > bound)) {
        bound = harvest.harvestDate;
      }
    }
  }
  return bound;
}

function hasNextPlanting(planting: Planting): boolean {
  return mockPlantings.some(
    (other) =>
      other.id !== planting.id &&
      other.field.id === planting.field.id &&
      other.status !== "CANCELLED" &&
      (other.plantingDate > planting.plantingDate ||
        (other.plantingDate === planting.plantingDate && other.createdAt > planting.createdAt)),
  );
}

export function createField({ body, user }: CropMockRequest): Field {
  assertCanWrite(user);
  const input = (body ?? {}) as Partial<CreateFieldInput>;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 100) {
    throw new MockError(400, "name must be between 1 and 100 characters");
  }
  const areaCheck = validatePositiveDecimal(String(input.area ?? ""), {
    maxScale: FIELD_AREA_MAX_SCALE,
    maxIntegerDigits: FIELD_AREA_MAX_INTEGER_DIGITS,
    example: "12,5",
  });
  if (areaCheck.error || !areaCheck.value) {
    throw new MockError(400, "area must be a positive decimal string");
  }
  const location =
    typeof input.location === "string" && input.location.trim() ? input.location.trim() : null;
  if (location && location.length > 255) {
    throw new MockError(400, "location must be at most 255 characters");
  }
  if (mockFields.some((f) => equalsName(f.name, name))) {
    throw new MockError(409, `A field named "${name}" already exists`);
  }

  const now = new Date().toISOString();
  const created: Field = {
    id: crypto.randomUUID(),
    name,
    area: areaCheck.value,
    location,
    activePlanting: null,
    isArchived: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  mockFields.unshift(created);
  return created;
}

export function updateField({ params: [id], body, user }: CropMockRequest): Field {
  assertCanWrite(user);
  const index = mockFields.findIndex((f) => f.id === id);
  if (index === -1) throw new MockError(404, "Field not found");
  const current = mockFields[index];
  const input = (body ?? {}) as Partial<UpdateFieldInput>;

  let name = current.name;
  if (input.name !== undefined) {
    name = input.name.trim();
    if (!name || name.length > 100) {
      throw new MockError(400, "name must be between 1 and 100 characters");
    }
    if (mockFields.some((f) => f.id !== id && equalsName(f.name, name))) {
      throw new MockError(409, `A field named "${name}" already exists`);
    }
  }

  let area = current.area;
  if (input.area !== undefined) {
    const areaCheck = validatePositiveDecimal(String(input.area), {
      maxScale: FIELD_AREA_MAX_SCALE,
      maxIntegerDigits: FIELD_AREA_MAX_INTEGER_DIGITS,
      example: "12,5",
    });
    if (areaCheck.error || !areaCheck.value) {
      throw new MockError(400, "area must be a positive decimal string");
    }
    area = areaCheck.value;
  }

  let location = current.location;
  if (input.location !== undefined) {
    const trimmed = typeof input.location === "string" ? input.location.trim() : "";
    if (trimmed.length > 255) {
      throw new MockError(400, "location must be at most 255 characters");
    }
    location = trimmed || null;
  }

  const updated: Field = {
    ...current,
    name,
    area,
    location,
    updatedAt: new Date().toISOString(),
  };
  mockFields[index] = updated;

  if (name !== current.name) {
    for (const planting of mockPlantings) {
      if (planting.field.id === id) planting.field = { id, name };
    }
  }
  return updated;
}

export function createCropType({ body, user }: CropMockRequest): CropType {
  assertCanWrite(user);
  const input = (body ?? {}) as Partial<CreateCropTypeInput>;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 100) {
    throw new MockError(400, "name must be between 1 and 100 characters");
  }
  const days = input.expectedGrowthDays;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > MAX_GROWTH_DAYS) {
    throw new MockError(400, "expectedGrowthDays must be an integer between 1 and 3650");
  }
  if (mockCropTypes.some((c) => equalsName(c.name, name))) {
    throw new MockError(409, `A crop type named "${name}" already exists`);
  }

  const now = new Date().toISOString();
  const created: CropType = {
    id: crypto.randomUUID(),
    name,
    expectedGrowthDays: days,
    isArchived: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  mockCropTypes.unshift(created);
  return created;
}

export function updateCropType({ params: [id], body, user }: CropMockRequest): CropType {
  assertCanWrite(user);
  const index = mockCropTypes.findIndex((c) => c.id === id);
  if (index === -1) throw new MockError(404, "Crop type not found");
  const current = mockCropTypes[index];
  const input = (body ?? {}) as Partial<UpdateCropTypeInput>;

  let name = current.name;
  if (input.name !== undefined) {
    name = input.name.trim();
    if (!name || name.length > 100) {
      throw new MockError(400, "name must be between 1 and 100 characters");
    }
    if (mockCropTypes.some((c) => c.id !== id && equalsName(c.name, name))) {
      throw new MockError(409, `A crop type named "${name}" already exists`);
    }
  }

  let expectedGrowthDays = current.expectedGrowthDays;
  if (input.expectedGrowthDays !== undefined) {
    const days = input.expectedGrowthDays;
    if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > MAX_GROWTH_DAYS) {
      throw new MockError(400, "expectedGrowthDays must be an integer between 1 and 3650");
    }
    expectedGrowthDays = days;
  }

  const updated: CropType = {
    ...current,
    name,
    expectedGrowthDays,
    updatedAt: new Date().toISOString(),
  };
  mockCropTypes[index] = updated;

  if (name !== current.name) {
    for (const planting of mockPlantings) {
      if (planting.cropType.id === id) {
        planting.cropType = { id, name };
        syncFieldActivePlanting(planting.field.id);
      }
    }
  }
  return updated;
}

export function archiveField({ params: [id], user }: CropMockRequest): Field {
  assertCanWrite(user);
  const index = mockFields.findIndex((f) => f.id === id);
  if (index === -1) throw new MockError(404, "Field not found");
  const current = mockFields[index];
  if (current.isArchived) return current;
  const hasActive = mockPlantings.some(
    (p) => p.field.id === id && isActivePlantingStatus(p.status),
  );
  if (hasActive) {
    throw new MockError(
      409,
      "This field has an active planting (PLANTED or GROWING); harvest or cancel it first",
    );
  }
  const now = new Date().toISOString();
  const updated: Field = {
    ...current,
    isArchived: true,
    archivedAt: now,
    updatedAt: now,
  };
  mockFields[index] = updated;
  return updated;
}

export function restoreField({ params: [id], user }: CropMockRequest): Field {
  assertCanWrite(user);
  const index = mockFields.findIndex((f) => f.id === id);
  if (index === -1) throw new MockError(404, "Field not found");
  const current = mockFields[index];
  if (!current.isArchived) return current;
  const updated: Field = {
    ...current,
    isArchived: false,
    archivedAt: null,
    updatedAt: new Date().toISOString(),
  };
  mockFields[index] = updated;
  return updated;
}

export function archiveCropType({ params: [id], user }: CropMockRequest): CropType {
  assertCanWrite(user);
  const index = mockCropTypes.findIndex((c) => c.id === id);
  if (index === -1) throw new MockError(404, "Crop type not found");
  const current = mockCropTypes[index];
  if (current.isArchived) return current;
  const now = new Date().toISOString();
  const updated: CropType = {
    ...current,
    isArchived: true,
    archivedAt: now,
    updatedAt: now,
  };
  mockCropTypes[index] = updated;
  return updated;
}

export function restoreCropType({ params: [id], user }: CropMockRequest): CropType {
  assertCanWrite(user);
  const index = mockCropTypes.findIndex((c) => c.id === id);
  if (index === -1) throw new MockError(404, "Crop type not found");
  const current = mockCropTypes[index];
  if (!current.isArchived) return current;
  const updated: CropType = {
    ...current,
    isArchived: false,
    archivedAt: null,
    updatedAt: new Date().toISOString(),
  };
  mockCropTypes[index] = updated;
  return updated;
}

export function createPlanting({ body, user }: CropMockRequest): Planting {
  assertCanWrite(user);
  const input = (body ?? {}) as Partial<CreatePlantingInput>;
  const field = mockFields.find((f) => f.id === input.fieldId);
  if (!field) throw new MockError(404, "Field not found");
  if (field.isArchived) {
    throw new MockError(409, "Field is archived and cannot be used for new records");
  }
  const cropType = mockCropTypes.find((c) => c.id === input.cropTypeId);
  if (!cropType) throw new MockError(404, "Crop type not found");
  if (cropType.isArchived) {
    throw new MockError(409, "Crop type is archived and cannot be used for new records");
  }

  if (!input.plantingDate || !DATE_RE.test(input.plantingDate)) {
    throw new MockError(400, "plantingDate must be a valid YYYY-MM-DD date");
  }
  const expectedHarvestDate =
    input.expectedHarvestDate && input.expectedHarvestDate.trim()
      ? input.expectedHarvestDate.trim()
      : addDaysUtc(input.plantingDate, cropType.expectedGrowthDays);

  if (!DATE_RE.test(expectedHarvestDate)) {
    throw new MockError(400, "expectedHarvestDate must be a valid YYYY-MM-DD date");
  }
  if (expectedHarvestDate < input.plantingDate) {
    throw new MockError(400, "expectedHarvestDate must be on or after plantingDate");
  }

  const activeOnField = mockPlantings.find(
    (p) => p.field.id === field.id && isActivePlantingStatus(p.status),
  );
  if (activeOnField) {
    throw new MockError(409, "This field already has an active planting (PLANTED or GROWING)");
  }

  const bound = previousCycleBound(field.id);
  if (bound && input.plantingDate < bound) {
    throw new MockError(
      409,
      `plantingDate overlaps the previous cycle on this field (must be on or after ${bound})`,
    );
  }

  const notes = typeof input.notes === "string" && input.notes.trim() ? input.notes.trim() : null;
  if (notes && notes.length > 1000) {
    throw new MockError(400, "notes must be at most 1000 characters");
  }

  const now = new Date().toISOString();
  const created: Planting = {
    id: crypto.randomUUID(),
    field: { id: field.id, name: field.name },
    cropType: { id: cropType.id, name: cropType.name },
    plantingDate: input.plantingDate,
    expectedHarvestDate,
    status: "PLANTED",
    notes,
    harvestCount: 0,
    totalHarvestKg: "0",
    createdAt: now,
    updatedAt: now,
  };
  mockPlantings.unshift(created);
  syncFieldActivePlanting(field.id);
  return created;
}

export function updatePlanting({ params: [id], body, user }: CropMockRequest): Planting {
  assertCanWrite(user);
  const index = mockPlantings.findIndex((p) => p.id === id);
  if (index === -1) throw new MockError(404, "Planting not found");
  const current = mockPlantings[index];
  const input = (body ?? {}) as Partial<UpdatePlantingInput>;

  const changesOtherThanNotes =
    input.plantingDate !== undefined ||
    input.expectedHarvestDate !== undefined ||
    input.status !== undefined;
  const isNoop =
    input.status === current.status && !input.plantingDate && !input.expectedHarvestDate;

  if (!isActivePlantingStatus(current.status) && changesOtherThanNotes && !isNoop) {
    throw new MockError(409, `A ${current.status} planting can only have its notes updated`);
  }

  if (input.status !== undefined && input.status !== current.status) {
    if (input.status === "HARVESTED") {
      throw new MockError(400, "Status HARVESTED is set automatically by recording a harvest");
    }
    if (!allowedPlantingStatusOptions(current.status).includes(input.status)) {
      throw new MockError(
        409,
        `Cannot change planting status from ${current.status} to ${input.status}`,
      );
    }
  }

  const plantingDate = input.plantingDate ?? current.plantingDate;
  const expectedHarvestDate = input.expectedHarvestDate ?? current.expectedHarvestDate;

  if (!DATE_RE.test(plantingDate) || !DATE_RE.test(expectedHarvestDate)) {
    throw new MockError(400, "Dates must use YYYY-MM-DD format");
  }
  if (expectedHarvestDate < plantingDate) {
    throw new MockError(400, "expectedHarvestDate must be on or after plantingDate");
  }

  if (input.plantingDate && isActivePlantingStatus(current.status)) {
    const bound = previousCycleBound(current.field.id, id);
    if (bound && plantingDate < bound) {
      throw new MockError(
        409,
        `plantingDate overlaps the previous cycle on this field (must be on or after ${bound})`,
      );
    }
  }

  let notes = current.notes;
  if (input.notes !== undefined) {
    if (input.notes === null) {
      notes = null;
    } else {
      const trimmed = input.notes.trim();
      if (trimmed.length > 1000) {
        throw new MockError(400, "notes must be at most 1000 characters");
      }
      notes = trimmed || null;
    }
  }

  const updated: Planting = {
    ...current,
    plantingDate,
    expectedHarvestDate,
    status: input.status ?? current.status,
    notes,
    updatedAt: new Date().toISOString(),
  };
  mockPlantings[index] = updated;
  syncFieldActivePlanting(current.field.id);
  return updated;
}

export function createHarvest({ params: [plantingId], body, user }: CropMockRequest): Harvest {
  assertCanWrite(user);
  const index = mockPlantings.findIndex((p) => p.id === plantingId);
  if (index === -1) throw new MockError(404, "Planting not found");
  const planting = mockPlantings[index];
  const field = mockFields.find((f) => f.id === planting.field.id);
  if (field?.isArchived) {
    throw new MockError(409, "Field is archived and cannot be used for new records");
  }

  if (planting.status === "CANCELLED") {
    throw new MockError(409, "Cannot record a harvest for a cancelled planting");
  }
  if (planting.status === "HARVESTED" && hasNextPlanting(planting)) {
    throw new MockError(409, "This cycle is closed: a newer planting already exists on the field");
  }

  const input = (body ?? {}) as Partial<CreateHarvestInput>;
  const qtyCheck = validatePositiveDecimal(String(input.quantity ?? ""), {
    maxScale: HARVEST_QTY_MAX_SCALE,
    maxIntegerDigits: HARVEST_QTY_MAX_INTEGER_DIGITS,
    example: "1250,5",
  });
  if (qtyCheck.error || !qtyCheck.value) {
    throw new MockError(400, "quantity must be a positive decimal string");
  }

  const harvestDate = input.harvestDate ?? "";
  if (!DATE_RE.test(harvestDate)) {
    throw new MockError(400, "harvestDate must be a valid YYYY-MM-DD date");
  }
  if (harvestDate < planting.plantingDate) {
    throw new MockError(400, "harvestDate cannot be before plantingDate");
  }
  if (harvestDate > todayUtc()) {
    throw new MockError(400, "harvestDate cannot be in the future");
  }

  const notes = typeof input.notes === "string" && input.notes.trim() ? input.notes.trim() : null;
  if (notes && notes.length > 1000) {
    throw new MockError(400, "notes must be at most 1000 characters");
  }

  const now = new Date().toISOString();
  const created: Harvest = {
    id: crypto.randomUUID(),
    plantingId,
    quantity: qtyCheck.value,
    unit: "KG",
    harvestDate,
    notes,
    createdAt: now,
  };
  mockHarvests.unshift(created);
  mockHarvests.sort(
    (a, b) => b.harvestDate.localeCompare(a.harvestDate) || b.createdAt.localeCompare(a.createdAt),
  );

  const updatedPlanting: Planting = {
    ...planting,
    status: isActivePlantingStatus(planting.status) ? "HARVESTED" : planting.status,
    harvestCount: planting.harvestCount + 1,
    totalHarvestKg: addDecimalStrings(planting.totalHarvestKg, qtyCheck.value, HARVEST_QTY_MAX_SCALE),
    updatedAt: now,
  };
  mockPlantings[index] = updatedPlanting;
  syncFieldActivePlanting(planting.field.id);
  return created;
}
