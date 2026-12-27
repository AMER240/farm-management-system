import { BadRequestException, ConflictException } from '@nestjs/common';
import { PlantingStatus } from '@prisma/client';

/**
 * GoF State. Each status of a planting is a class that answers for itself what
 * is allowed and which state comes next. The defaults describe a closed cycle,
 * so a state only overrides what it allows.
 */
export abstract class PlantingState {
  abstract readonly status: PlantingStatus;
  /** An active planting occupies its field. */
  readonly isActive: boolean = false;
  /** States that a user may choose. HARVESTED is never one of them. */
  protected readonly manualTargets: readonly PlantingStatus[] = [];

  changeTo(target: PlantingStatus): PlantingState {
    if (target === this.status) return this;
    if (target === PlantingStatus.HARVESTED) {
      throw new BadRequestException('Status HARVESTED is set automatically by recording a harvest');
    }
    if (!this.manualTargets.includes(target)) {
      throw new ConflictException(`Cannot change planting status from ${this.status} to ${target}`);
    }
    return stateOf(target);
  }

  /** Closed cycles keep their history: only notes may change. */
  assertDetailsEditable(): void {
    throw new ConflictException(`A ${this.status} planting can only have its notes updated`);
  }

  abstract recordHarvest(hasNextPlanting: boolean): PlantingState;
}

/** Shared by PLANTED and GROWING: editable, and the first harvest closes the cycle. */
abstract class ActivePlantingState extends PlantingState {
  override readonly isActive = true;

  override assertDetailsEditable(): void {}

  recordHarvest(): PlantingState {
    return stateOf(PlantingStatus.HARVESTED);
  }
}

export class PlantedState extends ActivePlantingState {
  readonly status = PlantingStatus.PLANTED;
  protected override readonly manualTargets = [PlantingStatus.GROWING, PlantingStatus.CANCELLED];
}

export class GrowingState extends ActivePlantingState {
  readonly status = PlantingStatus.GROWING;
  protected override readonly manualTargets = [PlantingStatus.CANCELLED];
}

export class HarvestedState extends PlantingState {
  readonly status = PlantingStatus.HARVESTED;

  /** Extra harvests are accepted until the next planting is created on the field. */
  recordHarvest(hasNextPlanting: boolean): PlantingState {
    if (hasNextPlanting) {
      throw new ConflictException(
        'This cycle is closed: a newer planting already exists on the field',
      );
    }
    return this;
  }
}

export class CancelledState extends PlantingState {
  readonly status = PlantingStatus.CANCELLED;

  recordHarvest(): PlantingState {
    throw new ConflictException('Cannot record a harvest for a cancelled planting');
  }
}

/** States hold no data of a planting, so one instance of each is shared. */
const STATES: Readonly<Record<PlantingStatus, PlantingState>> = {
  [PlantingStatus.PLANTED]: new PlantedState(),
  [PlantingStatus.GROWING]: new GrowingState(),
  [PlantingStatus.HARVESTED]: new HarvestedState(),
  [PlantingStatus.CANCELLED]: new CancelledState(),
};

function stateOf(status: PlantingStatus): PlantingState {
  return STATES[status];
}

export const ACTIVE_PLANTING_STATUSES: PlantingStatus[] = Object.values(STATES)
  .filter((state) => state.isActive)
  .map((state) => state.status);

/**
 * Context of the State pattern: one planting cycle. It delegates to the current
 * state and replaces it when the state answers with another one. Changes are in
 * memory; PlantingsService saves `status` under the field lock.
 */
export class PlantingCycle {
  private state: PlantingState;

  constructor(status: PlantingStatus) {
    this.state = stateOf(status);
  }

  get status(): PlantingStatus {
    return this.state.status;
  }

  get isActive(): boolean {
    return this.state.isActive;
  }

  changeStatus(target: PlantingStatus): void {
    this.state = this.state.changeTo(target);
  }

  assertDetailsEditable(): void {
    this.state.assertDetailsEditable();
  }

  recordHarvest(hasNextPlanting: boolean): void {
    this.state = this.state.recordHarvest(hasNextPlanting);
  }
}
