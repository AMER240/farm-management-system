import { BadRequestException, ConflictException } from '@nestjs/common';
import { PlantingStatus } from '@prisma/client';
import { parseDateOnly } from '../../common/validation/date-only';
import { PlantingPolicy } from './planting-policy';

const d = parseDateOnly;

describe('PlantingPolicy', () => {
  describe('resolveExpectedHarvestDate', () => {
    it('defaults to plantingDate + expectedGrowthDays', () => {
      expect(PlantingPolicy.resolveExpectedHarvestDate(d('2026-03-01'), 120)).toEqual(
        d('2026-06-29'),
      );
    });

    it('accepts an explicit date equal to the planting date', () => {
      expect(
        PlantingPolicy.resolveExpectedHarvestDate(d('2026-03-01'), 120, d('2026-03-01')),
      ).toEqual(d('2026-03-01'));
    });

    it('rejects an expected harvest before planting', () => {
      expect(() =>
        PlantingPolicy.resolveExpectedHarvestDate(d('2026-03-01'), 120, d('2026-02-28')),
      ).toThrow(BadRequestException);
    });
  });

  describe('assertStartsAfterPreviousCycle', () => {
    it('allows the first cycle and a cycle starting on the bound', () => {
      expect(() =>
        PlantingPolicy.assertStartsAfterPreviousCycle(d('2026-01-01'), null),
      ).not.toThrow();
      expect(() =>
        PlantingPolicy.assertStartsAfterPreviousCycle(d('2026-07-10'), d('2026-07-10')),
      ).not.toThrow();
    });

    it('rejects a cycle that overlaps the previous one', () => {
      expect(() =>
        PlantingPolicy.assertStartsAfterPreviousCycle(d('2026-07-09'), d('2026-07-10')),
      ).toThrow(ConflictException);
    });
  });

  describe('assertStatusTransition', () => {
    it.each([
      [PlantingStatus.PLANTED, PlantingStatus.GROWING],
      [PlantingStatus.PLANTED, PlantingStatus.CANCELLED],
      [PlantingStatus.GROWING, PlantingStatus.CANCELLED],
      [PlantingStatus.GROWING, PlantingStatus.GROWING],
    ])('allows %s -> %s', (from, to) => {
      expect(() => PlantingPolicy.assertStatusTransition(from, to)).not.toThrow();
    });

    it.each([
      [PlantingStatus.GROWING, PlantingStatus.PLANTED],
      [PlantingStatus.CANCELLED, PlantingStatus.PLANTED],
      [PlantingStatus.HARVESTED, PlantingStatus.GROWING],
      [PlantingStatus.HARVESTED, PlantingStatus.CANCELLED],
    ])('rejects %s -> %s with 409', (from, to) => {
      expect(() => PlantingPolicy.assertStatusTransition(from, to)).toThrow(ConflictException);
    });

    it('never allows setting HARVESTED manually', () => {
      expect(() =>
        PlantingPolicy.assertStatusTransition(PlantingStatus.GROWING, PlantingStatus.HARVESTED),
      ).toThrow(BadRequestException);
    });
  });

  describe('assertEditable', () => {
    it('only allows notes on closed plantings', () => {
      expect(() => PlantingPolicy.assertEditable(PlantingStatus.HARVESTED, false)).not.toThrow();
      expect(() => PlantingPolicy.assertEditable(PlantingStatus.CANCELLED, true)).toThrow(
        ConflictException,
      );
      expect(() => PlantingPolicy.assertEditable(PlantingStatus.GROWING, true)).not.toThrow();
    });
  });

  describe('assertHarvestDate', () => {
    const planted = d('2026-03-01');
    const today = d('2026-07-15');

    it('accepts boundaries: planting day and today', () => {
      expect(() => PlantingPolicy.assertHarvestDate(planted, planted, today)).not.toThrow();
      expect(() => PlantingPolicy.assertHarvestDate(today, planted, today)).not.toThrow();
    });

    it('rejects a harvest before planting', () => {
      expect(() => PlantingPolicy.assertHarvestDate(d('2026-02-28'), planted, today)).toThrow(
        BadRequestException,
      );
    });

    it('rejects a future harvest', () => {
      expect(() => PlantingPolicy.assertHarvestDate(d('2026-07-16'), planted, today)).toThrow(
        BadRequestException,
      );
    });
  });

  describe('assertCanRecordHarvest', () => {
    it('rejects cancelled plantings', () => {
      expect(() => PlantingPolicy.assertCanRecordHarvest(PlantingStatus.CANCELLED, false)).toThrow(
        ConflictException,
      );
    });

    it('allows extra harvests on a closed cycle until the next planting', () => {
      expect(() =>
        PlantingPolicy.assertCanRecordHarvest(PlantingStatus.HARVESTED, false),
      ).not.toThrow();
      expect(() => PlantingPolicy.assertCanRecordHarvest(PlantingStatus.HARVESTED, true)).toThrow(
        ConflictException,
      );
    });

    it('allows the first harvest of an active planting', () => {
      expect(() =>
        PlantingPolicy.assertCanRecordHarvest(PlantingStatus.GROWING, false),
      ).not.toThrow();
    });
  });
});
