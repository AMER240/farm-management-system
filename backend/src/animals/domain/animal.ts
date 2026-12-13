import { BadRequestException, ConflictException } from '@nestjs/common';
import { AnimalGender, AnimalStatus, AnimalType } from '@prisma/client';
import { formatDateOnly } from '../../common/validation/date-only';

/** Persistence-independent state of an animal. */
export interface AnimalProps {
  id: string;
  tagNumber: string;
  name: string | null;
  type: AnimalType;
  birthDate: Date;
  gender: AnimalGender;
  status: AnimalStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** Editable details (everything except id, status and timestamps). */
export interface AnimalDetailsPatch {
  tagNumber?: string;
  name?: string | null;
  type?: AnimalType;
  birthDate?: Date;
  gender?: AnimalGender;
}

/** SOLD and DECEASED archive the animal: they are terminal. */
export const ARCHIVED_STATUSES: readonly AnimalStatus[] = [
  AnimalStatus.SOLD,
  AnimalStatus.DECEASED,
];

/**
 * Allowed status transitions. An animal is never deleted; it is archived by
 * moving it to SOLD or DECEASED, after which its history is read-only.
 */
const TRANSITIONS: Record<AnimalStatus, readonly AnimalStatus[]> = {
  [AnimalStatus.ACTIVE]: [AnimalStatus.SICK, AnimalStatus.SOLD, AnimalStatus.DECEASED],
  [AnimalStatus.SICK]: [AnimalStatus.ACTIVE, AnimalStatus.SOLD, AnimalStatus.DECEASED],
  [AnimalStatus.SOLD]: [],
  [AnimalStatus.DECEASED]: [],
};

/**
 * Animal domain class (BE-03). Encapsulates the status life cycle and the date
 * rules so that services and other modules (BE-04 production) cannot put an
 * animal into an invalid state. State only changes through its methods.
 */
export class Animal {
  private constructor(private props: AnimalProps) {}

  static fromPersistence(props: AnimalProps): Animal {
    return new Animal({ ...props });
  }

  /** A birth date may not be in the future. `today` is midnight UTC. */
  static assertValidBirthDate(birthDate: Date, today: Date): void {
    if (birthDate.getTime() > today.getTime()) {
      throw new BadRequestException('birthDate cannot be in the future');
    }
  }

  static isArchivedStatus(status: AnimalStatus): boolean {
    return ARCHIVED_STATUSES.includes(status);
  }

  static allowedTransitions(from: AnimalStatus): readonly AnimalStatus[] {
    return TRANSITIONS[from];
  }

  get id(): string {
    return this.props.id;
  }
  get tagNumber(): string {
    return this.props.tagNumber;
  }
  get type(): AnimalType {
    return this.props.type;
  }
  get status(): AnimalStatus {
    return this.props.status;
  }
  get birthDate(): Date {
    return this.props.birthDate;
  }

  get isArchived(): boolean {
    return Animal.isArchivedStatus(this.props.status);
  }

  /**
   * New health and production records may only be added while the animal is on
   * the farm. Existing records stay correctable after archiving.
   */
  canReceiveRecords(): boolean {
    return !this.isArchived;
  }

  canTransitionTo(to: AnimalStatus): boolean {
    return Animal.allowedTransitions(this.props.status).includes(to);
  }

  /** Moves to a new status. Throws 409 for a transition the life cycle does not allow. */
  changeStatus(to: AnimalStatus): void {
    if (to === this.props.status) {
      throw new ConflictException(`Animal is already ${to}`);
    }
    if (!this.canTransitionTo(to)) {
      throw new ConflictException(
        this.isArchived
          ? `Animal is archived as ${this.props.status}; its status can no longer change`
          : `Animal status cannot change from ${this.props.status} to ${to}`,
      );
    }
    this.props.status = to;
  }

  /** Archived animals are read-only (history is preserved). */
  assertEditable(): void {
    if (this.isArchived) {
      throw new ConflictException(
        `Animal is archived as ${this.props.status} and can no longer be changed`,
      );
    }
  }

  assertCanReceiveRecords(): void {
    if (!this.canReceiveRecords()) {
      throw new ConflictException(
        `Animal is archived as ${this.props.status}; new records cannot be added`,
      );
    }
  }

  /**
   * Applies edited details. `earliestRecordDate` is the oldest record of the
   * animal: the birth date cannot move after it. `hasProduction` tells whether
   * production records exist: the species is then fixed, so milk/egg history
   * always matches the animal that produced it (BE-04).
   */
  updateDetails(
    patch: AnimalDetailsPatch,
    today: Date,
    earliestRecordDate: Date | null,
    hasProduction = false,
  ): void {
    this.assertEditable();
    if (patch.type !== undefined && patch.type !== this.props.type && hasProduction) {
      throw new ConflictException(
        `type cannot be changed from ${this.props.type} once production records exist`,
      );
    }
    if (patch.birthDate) {
      Animal.assertValidBirthDate(patch.birthDate, today);
      if (earliestRecordDate && patch.birthDate.getTime() > earliestRecordDate.getTime()) {
        throw new BadRequestException(
          `birthDate cannot be after the animal's first record (${formatDateOnly(earliestRecordDate)})`,
        );
      }
    }
    const defined = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    ) as AnimalDetailsPatch;
    this.props = { ...this.props, ...defined };
  }

  /** Record dates (health, production) must be between birth and today, inclusive. */
  assertValidRecordDate(recordDate: Date, today: Date): void {
    if (recordDate.getTime() > today.getTime()) {
      throw new BadRequestException('recordDate cannot be in the future');
    }
    if (recordDate.getTime() < this.props.birthDate.getTime()) {
      throw new BadRequestException(
        `recordDate cannot be before the animal's birthDate (${formatDateOnly(this.props.birthDate)})`,
      );
    }
  }

  toSnapshot(): AnimalProps {
    return { ...this.props };
  }
}
