import type { DateOnly, DecimalString, Timestamp } from "./common";

// Matches docs/api/animals.md (BE-03) and docs/api/production.md (BE-04).

export type AnimalType = "COW" | "CHICKEN" | "SHEEP" | "GOAT";
export type AnimalStatus = "ACTIVE" | "SICK" | "SOLD" | "DECEASED";
export type AnimalGender = "FEMALE" | "MALE";
export type ProductType = "MILK" | "EGGS";
export type ProductionUnit = "LITER" | "PIECE";

export interface Animal {
  id: string;
  tagNumber: string;
  name: string | null;
  type: AnimalType;
  birthDate: DateOnly;
  gender: AnimalGender;
  status: AnimalStatus;
  /** True for SOLD and DECEASED: the animal is read-only and gets no new records. */
  isArchived: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface HealthRecord {
  id: string;
  animalId: string;
  diagnosis: string;
  treatment: string | null;
  recordDate: DateOnly;
  notes: string | null;
  /** Archived records are hidden from the default list but kept (docs/api/archiving.md). */
  isArchived: boolean;
  archivedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProductionRecord {
  id: string;
  animalId: string;
  productType: ProductType;
  quantity: DecimalString;
  unit: ProductionUnit;
  recordDate: DateOnly;
  notes: string | null;
}

/** Body of POST /animals. New animals start as ACTIVE. PATCH takes any subset, plus `status`. */
export interface AnimalInput {
  tagNumber: string;
  name: string | null;
  type: AnimalType;
  birthDate: DateOnly;
  gender: AnimalGender;
}

export type HealthRecordInput = Pick<
  HealthRecord,
  "diagnosis" | "treatment" | "recordDate" | "notes"
>;
export type ProductionRecordInput = Omit<ProductionRecord, "id" | "animalId">;
