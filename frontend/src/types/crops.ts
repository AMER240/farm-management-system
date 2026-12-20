import type { DateOnly, DecimalString, Timestamp } from "./common";

export type PlantingStatus = "PLANTED" | "GROWING" | "HARVESTED" | "CANCELLED";

export interface Field {
  id: string;
  name: string;
  /** Hectares. */
  area: DecimalString;
  location: string | null;
  activePlanting: {
    id: string;
    cropTypeName: string;
    status: PlantingStatus;
    plantingDate: DateOnly;
    expectedHarvestDate: DateOnly;
  } | null;
  isArchived: boolean;
  archivedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CropType {
  id: string;
  name: string;
  expectedGrowthDays: number;
  isArchived: boolean;
  archivedAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Planting {
  id: string;
  field: { id: string; name: string };
  cropType: { id: string; name: string };
  plantingDate: DateOnly;
  expectedHarvestDate: DateOnly;
  status: PlantingStatus;
  notes: string | null;
  harvestCount: number;
  totalHarvestKg: DecimalString;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Harvest {
  id: string;
  plantingId: string;
  quantity: DecimalString;
  unit: "KG";
  harvestDate: DateOnly;
  notes: string | null;
  createdAt: Timestamp;
}

export interface CreateFieldInput {
  name: string;
  area: DecimalString;
  location?: string;
}

export interface UpdateFieldInput {
  name?: string;
  area?: DecimalString;
  location?: string;
}

export interface CreateCropTypeInput {
  name: string;
  expectedGrowthDays: number;
}

export interface UpdateCropTypeInput {
  name?: string;
  expectedGrowthDays?: number;
}

export interface CreatePlantingInput {
  fieldId: string;
  cropTypeId: string;
  plantingDate: DateOnly;
  expectedHarvestDate?: DateOnly;
  notes?: string;
}

export interface UpdatePlantingInput {
  plantingDate?: DateOnly;
  expectedHarvestDate?: DateOnly;
  status?: PlantingStatus;
  notes?: string | null;
}

export interface CreateHarvestInput {
  quantity: DecimalString;
  harvestDate: DateOnly;
  notes?: string;
}
