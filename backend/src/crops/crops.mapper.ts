import { CropType, Field, Harvest, Planting, Prisma } from '@prisma/client';
import { toArchiveState } from '../common/archive/archive';
import { decimalToString } from '../common/validation/decimal';
import { formatDateOnly } from '../common/validation/date-only';
import { CropTypeResponseDto } from './dto/crop-type.dto';
import { FieldResponseDto } from './dto/field.dto';
import { HarvestResponseDto } from './dto/harvest.dto';
import { PlantingResponseDto } from './dto/planting.dto';

export type FieldWithActive = Field & {
  plantings: (Planting & { cropType: Pick<CropType, 'name'> })[];
};

export type PlantingWithRefs = Planting & {
  field: Pick<Field, 'id' | 'name'>;
  cropType: Pick<CropType, 'id' | 'name'>;
  _count: { harvests: number };
};

export function toFieldResponse(field: FieldWithActive): FieldResponseDto {
  const active = field.plantings[0];
  return {
    id: field.id,
    name: field.name,
    area: decimalToString(field.area),
    location: field.location,
    activePlanting: active
      ? {
          id: active.id,
          cropTypeName: active.cropType.name,
          status: active.status,
          plantingDate: formatDateOnly(active.plantingDate),
          expectedHarvestDate: formatDateOnly(active.expectedHarvestDate),
        }
      : null,
    ...toArchiveState(field.archivedAt),
    createdAt: field.createdAt.toISOString(),
    updatedAt: field.updatedAt.toISOString(),
  };
}

export function toCropTypeResponse(c: CropType): CropTypeResponseDto {
  return {
    id: c.id,
    name: c.name,
    expectedGrowthDays: c.expectedGrowthDays,
    ...toArchiveState(c.archivedAt),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export function toPlantingResponse(
  p: PlantingWithRefs,
  totalHarvestKg: Prisma.Decimal | null,
): PlantingResponseDto {
  return {
    id: p.id,
    field: { id: p.field.id, name: p.field.name },
    cropType: { id: p.cropType.id, name: p.cropType.name },
    plantingDate: formatDateOnly(p.plantingDate),
    expectedHarvestDate: formatDateOnly(p.expectedHarvestDate),
    status: p.status,
    notes: p.notes,
    harvestCount: p._count.harvests,
    totalHarvestKg: decimalToString(totalHarvestKg),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export function toHarvestResponse(h: Harvest): HarvestResponseDto {
  return {
    id: h.id,
    plantingId: h.plantingId,
    quantity: decimalToString(h.quantity),
    unit: 'KG',
    harvestDate: formatDateOnly(h.harvestDate),
    notes: h.notes,
    createdAt: h.createdAt.toISOString(),
  };
}
