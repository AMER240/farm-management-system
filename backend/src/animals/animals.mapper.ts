import { HealthRecord } from '@prisma/client';
import { toArchiveState } from '../common/archive/archive';
import { formatDateOnly } from '../common/validation/date-only';
import { Animal } from './domain/animal';
import { AnimalResponseDto } from './dto/animal.dto';
import { HealthRecordResponseDto } from './dto/health-record.dto';

export function toAnimalResponse(animal: Animal): AnimalResponseDto {
  const a = animal.toSnapshot();
  return {
    id: a.id,
    tagNumber: a.tagNumber,
    name: a.name,
    type: a.type,
    birthDate: formatDateOnly(a.birthDate),
    gender: a.gender,
    status: a.status,
    isArchived: animal.isArchived,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export function toHealthRecordResponse(r: HealthRecord): HealthRecordResponseDto {
  return {
    id: r.id,
    animalId: r.animalId,
    diagnosis: r.diagnosis,
    treatment: r.treatment,
    recordDate: formatDateOnly(r.recordDate),
    notes: r.notes,
    ...toArchiveState(r.archivedAt),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
