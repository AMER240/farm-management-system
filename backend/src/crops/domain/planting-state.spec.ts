import { BadRequestException, ConflictException } from '@nestjs/common';
import { PlantingStatus } from '@prisma/client';
import { ACTIVE_PLANTING_STATUSES, PlantingCycle } from './planting-state';

const { PLANTED, GROWING, HARVESTED, CANCELLED } = PlantingStatus;

describe('PlantingCycle (State)', () => {
  it.each([
    [PLANTED, GROWING],
    [PLANTED, CANCELLED],
    [GROWING, CANCELLED],
    [PLANTED, PLANTED],
    [GROWING, GROWING],
    [HARVESTED, HARVESTED],
    [CANCELLED, CANCELLED],
  ])('changes %s -> %s', (from, to) => {
    const cycle = new PlantingCycle(from);
    cycle.changeStatus(to);
    expect(cycle.status).toBe(to);
  });

  it.each([
    [GROWING, PLANTED],
    [HARVESTED, PLANTED],
    [HARVESTED, GROWING],
    [HARVESTED, CANCELLED],
    [CANCELLED, PLANTED],
    [CANCELLED, GROWING],
  ])('rejects %s -> %s with 409 and keeps the state', (from, to) => {
    const cycle = new PlantingCycle(from);
    expect(() => cycle.changeStatus(to)).toThrow(ConflictException);
    expect(cycle.status).toBe(from);
  });

  it.each([PLANTED, GROWING, CANCELLED])('never sets HARVESTED by hand from %s', (from) => {
    expect(() => new PlantingCycle(from).changeStatus(HARVESTED)).toThrow(BadRequestException);
  });

  it('only lets active plantings change more than their notes', () => {
    for (const status of [PLANTED, GROWING]) {
      expect(() => new PlantingCycle(status).assertDetailsEditable()).not.toThrow();
    }
    for (const status of [HARVESTED, CANCELLED]) {
      expect(() => new PlantingCycle(status).assertDetailsEditable()).toThrow(ConflictException);
    }
  });

  it.each([PLANTED, GROWING])('closes a %s cycle with its first harvest', (from) => {
    const cycle = new PlantingCycle(from);
    cycle.recordHarvest(false);
    expect(cycle.status).toBe(HARVESTED);
    expect(cycle.isActive).toBe(false);
  });

  it('accepts extra harvests on a closed cycle until the next planting', () => {
    const cycle = new PlantingCycle(HARVESTED);
    cycle.recordHarvest(false);
    expect(cycle.status).toBe(HARVESTED);
    expect(() => cycle.recordHarvest(true)).toThrow(ConflictException);
  });

  it('rejects harvests on a cancelled planting', () => {
    expect(() => new PlantingCycle(CANCELLED).recordHarvest(false)).toThrow(ConflictException);
  });

  it('counts PLANTED and GROWING as active', () => {
    expect(ACTIVE_PLANTING_STATUSES).toEqual([PLANTED, GROWING]);
  });
});
