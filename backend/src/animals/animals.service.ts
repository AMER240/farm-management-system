import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { rethrowUnique } from '../common/errors/prisma-errors';
import { paginated, Paginated, toSkipTake } from '../common/pagination/pagination-query.dto';
import { parseDateOnly, todayUtc } from '../common/validation/date-only';
import { toAnimalResponse } from './animals.mapper';
import { ANIMALS_REPOSITORY, AnimalsRepository, AnimalTransaction } from './animals.repository';
import { Animal } from './domain/animal';
import {
  AnimalResponseDto,
  CreateAnimalDto,
  ListAnimalsQueryDto,
  UpdateAnimalDto,
} from './dto/animal.dto';

const DUPLICATE_TAG = 'An animal with this tagNumber already exists';

@Injectable()
export class AnimalsService {
  /** Clock is overridable in tests. */
  now: () => Date = () => new Date();

  constructor(@Inject(ANIMALS_REPOSITORY) private readonly repo: AnimalsRepository) {}

  async list(query: ListAnimalsQueryDto): Promise<Paginated<AnimalResponseDto>> {
    const { skip, take } = toSkipTake(query);
    const [rows, total] = await this.repo.findMany(
      { type: query.type, status: query.status, tag: query.tag || undefined },
      skip,
      take,
    );
    return paginated(
      rows.map((r) => toAnimalResponse(Animal.fromPersistence(r))),
      total,
      query,
    );
  }

  async get(id: string): Promise<AnimalResponseDto> {
    return toAnimalResponse(await this.getDomainAnimal(id));
  }

  /**
   * Loads the animal domain object or throws 404. Used by nested resources
   * (health records here, production records in BE-04) to check the parent.
   */
  async getDomainAnimal(id: string, tx?: AnimalTransaction): Promise<Animal> {
    const row = await this.repo.findById(id, tx);
    if (!row) throw new NotFoundException('Animal not found');
    return Animal.fromPersistence(row);
  }

  withLockedAnimal<T>(
    id: string,
    work: (animal: Animal, tx: AnimalTransaction) => Promise<T>,
  ): Promise<T> {
    return this.repo.withAnimalLock(id, async (tx) => work(await this.getDomainAnimal(id, tx), tx));
  }

  async create(dto: CreateAnimalDto): Promise<AnimalResponseDto> {
    const birthDate = parseDateOnly(dto.birthDate);
    Animal.assertValidBirthDate(birthDate, todayUtc(this.now()));
    try {
      const row = await this.repo.create({
        tagNumber: dto.tagNumber,
        name: dto.name || null,
        type: dto.type,
        birthDate,
        gender: dto.gender,
      });
      return toAnimalResponse(Animal.fromPersistence(row));
    } catch (e) {
      rethrowUnique(e, DUPLICATE_TAG);
    }
  }

  /** Edits details and/or changes status. Archived animals are read-only. */
  async update(id: string, dto: UpdateAnimalDto): Promise<AnimalResponseDto> {
    return this.withLockedAnimal(id, async (animal, tx) => {
      const expectedStatus = animal.status;
      const today = todayUtc(this.now());

      const hasDetails = ['tagNumber', 'name', 'type', 'birthDate', 'gender'].some(
        (k) => dto[k as keyof UpdateAnimalDto] !== undefined,
      );
      const statusChanges = dto.status !== undefined && dto.status !== animal.status;
      if (!hasDetails && !statusChanges) return toAnimalResponse(animal);

      if (hasDetails) {
        const birthDate = dto.birthDate ? parseDateOnly(dto.birthDate) : undefined;
        animal.updateDetails(
          {
            tagNumber: dto.tagNumber,
            name: dto.name === undefined ? undefined : dto.name || null,
            type: dto.type,
            birthDate,
            gender: dto.gender,
          },
          today,
          birthDate ? await this.repo.earliestRecordDate(tx, id) : null,
          // Checked under the animal row lock, so no production can slip in.
          dto.type !== undefined && dto.type !== animal.type
            ? await this.repo.hasProductionRecords(tx, id)
            : false,
        );
      }
      // Details are applied before the status so that archiving in the same
      // request is still allowed, but nothing can change once archived.
      if (statusChanges) animal.changeStatus(dto.status!);

      const s = animal.toSnapshot();
      try {
        const row = await this.repo.updateIfStatus(tx, id, expectedStatus, {
          tagNumber: s.tagNumber,
          name: s.name,
          type: s.type,
          birthDate: s.birthDate,
          gender: s.gender,
          status: s.status,
        });
        if (!row) {
          throw new ConflictException(
            'Animal status was changed by someone else; reload and retry',
          );
        }
        return toAnimalResponse(Animal.fromPersistence(row));
      } catch (e) {
        rethrowUnique(e, DUPLICATE_TAG);
      }
    });
  }
}
