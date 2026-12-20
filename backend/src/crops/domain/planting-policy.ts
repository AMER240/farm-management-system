import { BadRequestException, ConflictException } from '@nestjs/common';
import { PlantingStatus } from '@prisma/client';
import { addDays, formatDateOnly } from '../../common/validation/date-only';

export const ACTIVE_PLANTING_STATUSES: PlantingStatus[] = [
  PlantingStatus.PLANTED,
  PlantingStatus.GROWING,
];

export const isActivePlanting = (status: PlantingStatus): boolean =>
  ACTIVE_PLANTING_STATUSES.includes(status);

/**
 * Manual status transitions. HARVESTED is reachable only by recording the
 * first harvest; HARVESTED and CANCELLED are terminal to preserve history.
 */
const MANUAL_TRANSITIONS: Record<PlantingStatus, PlantingStatus[]> = {
  [PlantingStatus.PLANTED]: [PlantingStatus.GROWING, PlantingStatus.CANCELLED],
  [PlantingStatus.GROWING]: [PlantingStatus.CANCELLED],
  [PlantingStatus.HARVESTED]: [],
  [PlantingStatus.CANCELLED]: [],
};

/** Pure business rules for the planting / harvest cycle (BE-05). */
export class PlantingPolicy {
  /** Uses the explicit date or plantingDate + crop growth days. */
  static resolveExpectedHarvestDate(
    plantingDate: Date,
    expectedGrowthDays: number,
    explicit?: Date,
  ): Date {
    const expected = explicit ?? addDays(plantingDate, expectedGrowthDays);
    PlantingPolicy.assertExpectedNotBeforePlanting(plantingDate, expected);
    return expected;
  }

  static assertExpectedNotBeforePlanting(plantingDate: Date, expected: Date): void {
    if (expected.getTime() < plantingDate.getTime()) {
      throw new BadRequestException('expectedHarvestDate must be on or after plantingDate');
    }
  }

  /**
   * A new cycle may not start before the previous cycle on the same field
   * (its planting date or its latest harvest).
   */
  static assertStartsAfterPreviousCycle(plantingDate: Date, previousCycleBound: Date | null): void {
    if (previousCycleBound && plantingDate.getTime() < previousCycleBound.getTime()) {
      throw new ConflictException(
        `plantingDate overlaps the previous cycle on this field (must be on or after ${formatDateOnly(previousCycleBound)})`,
      );
    }
  }

  static assertStatusTransition(from: PlantingStatus, to: PlantingStatus): void {
    if (from === to) return;
    if (to === PlantingStatus.HARVESTED) {
      throw new BadRequestException('Status HARVESTED is set automatically by recording a harvest');
    }
    if (!MANUAL_TRANSITIONS[from].includes(to)) {
      throw new ConflictException(`Cannot change planting status from ${from} to ${to}`);
    }
  }

  /** Closed cycles keep their history: only notes may change. */
  static assertEditable(status: PlantingStatus, changesOtherThanNotes: boolean): void {
    if (!isActivePlanting(status) && changesOtherThanNotes) {
      throw new ConflictException(`A ${status} planting can only have its notes updated`);
    }
  }

  static assertHarvestDate(harvestDate: Date, plantingDate: Date, today: Date): void {
    if (harvestDate.getTime() < plantingDate.getTime()) {
      throw new BadRequestException('harvestDate cannot be before plantingDate');
    }
    if (harvestDate.getTime() > today.getTime()) {
      throw new BadRequestException('harvestDate cannot be in the future');
    }
  }

  /**
   * Harvests are not allowed on cancelled plantings. After the first harvest
   * closes the cycle, extra entries are allowed only until the next planting
   * is created on the same field.
   */
  static assertCanRecordHarvest(status: PlantingStatus, hasNextPlanting: boolean): void {
    if (status === PlantingStatus.CANCELLED) {
      throw new ConflictException('Cannot record a harvest for a cancelled planting');
    }
    if (status === PlantingStatus.HARVESTED && hasNextPlanting) {
      throw new ConflictException(
        'This cycle is closed: a newer planting already exists on the field',
      );
    }
  }

  /**
   * A field with a running cycle cannot be archived: the cycle could not be
   * harvested afterwards. Close or cancel the planting first.
   */
  static assertFieldCanBeArchived(hasActivePlanting: boolean): void {
    if (hasActivePlanting) {
      throw new ConflictException(
        'This field has an active planting (PLANTED or GROWING); harvest or cancel it first',
      );
    }
  }

  /** Status after a harvest is recorded: the first harvest closes the cycle. */
  static statusAfterHarvest(): PlantingStatus {
    return PlantingStatus.HARVESTED;
  }
}
