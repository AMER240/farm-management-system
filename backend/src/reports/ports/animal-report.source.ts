/**
 * Port implemented by the animals module (BE-03). The reports module depends
 * on this abstraction, not on the animals schema (Dependency Inversion).
 * Counts are current state and are not date filtered.
 */
export interface AnimalReportSource {
  countByType(): Promise<{ type: string; count: number }[]>;
  countByStatus(): Promise<{ status: string; count: number }[]>;
}

export const ANIMAL_REPORT_SOURCE = Symbol('ANIMAL_REPORT_SOURCE');

/** Used until BE-03 provides a real implementation: reports zero animals. */
export class EmptyAnimalReportSource implements AnimalReportSource {
  async countByType(): Promise<{ type: string; count: number }[]> {
    return [];
  }
  async countByStatus(): Promise<{ status: string; count: number }[]> {
    return [];
  }
}
