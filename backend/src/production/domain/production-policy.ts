import { ConflictException } from '@nestjs/common';
import { AnimalStatus, AnimalType } from '@prisma/client';

/** What the production rules need from the BE-03 domain Animal. */
export interface ProducingAnimal {
  readonly type: AnimalType;
  readonly status: AnimalStatus;
  canReceiveRecords(): boolean;
  /** 400 when the date is in the future or before the animal's birth date. */
  assertValidRecordDate(recordDate: Date, today: Date): void;
}

/** Product-independent rules for production records. */
export class ProductionPolicy {
  /** Sold or deceased animals cannot get new production. */
  static assertCanProduce(animal: ProducingAnimal): void {
    if (!animal.canReceiveRecords()) {
      throw new ConflictException(`A ${animal.status} animal cannot have new production records`);
    }
  }
}
