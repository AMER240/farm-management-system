import { BadRequestException, ConflictException } from '@nestjs/common';
import { addDays, formatDateOnly } from '../../common/validation/date-only';

/**
 * Date and field rules for the planting / harvest cycle (BE-05). Rules that
 * depend on the planting status are in planting-state.ts.
 */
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

  static assertHarvestDate(harvestDate: Date, plantingDate: Date, today: Date): void {
    if (harvestDate.getTime() < plantingDate.getTime()) {
      throw new BadRequestException('harvestDate cannot be before plantingDate');
    }
    if (harvestDate.getTime() > today.getTime()) {
      throw new BadRequestException('harvestDate cannot be in the future');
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
}
