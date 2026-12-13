import { ProductionRecord } from '@prisma/client';
import { formatDateOnly } from '../common/validation/date-only';
import { decimalToString } from '../common/validation/decimal';
import { ProductionRecordResponseDto } from './dto/production-record.dto';

export function toProductionResponse(r: ProductionRecord): ProductionRecordResponseDto {
  return {
    id: r.id,
    animalId: r.animalId,
    productType: r.productType,
    quantity: decimalToString(r.quantity),
    unit: r.unit,
    recordDate: formatDateOnly(r.recordDate),
    notes: r.notes,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
