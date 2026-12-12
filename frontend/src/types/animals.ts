import type { DateOnly, DecimalString, Timestamp } from "./common";

// Based on issues #3 (BE-03) and #4 (BE-04). The backend modules do not exist
// yet, and the issues do not list the gender values: check against Swagger.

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

export type HealthRecordInput = Omit<HealthRecord, "id" | "animalId">;
export type ProductionRecordInput = Omit<ProductionRecord, "id" | "animalId">;
