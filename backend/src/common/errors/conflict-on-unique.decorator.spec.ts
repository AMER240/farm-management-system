import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ConflictOnUnique } from './conflict-on-unique.decorator';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: 'test' });

class Example {
  constructor(private readonly outcome: Error | string) {}

  @ConflictOnUnique((_id: string, dto: { name: string }) => `"${dto.name}" already exists`)
  async rename(id: string, dto: { name: string }): Promise<string> {
    if (this.outcome instanceof Error) throw this.outcome;
    return `${this.outcome} ${id} ${dto.name}`;
  }

  @ConflictOnUnique('duplicate')
  async create(): Promise<void> {
    throw this.outcome;
  }
}

describe('@ConflictOnUnique', () => {
  it('keeps this, the arguments and the result', async () => {
    await expect(new Example('ok').rename('1', { name: 'North' })).resolves.toBe('ok 1 North');
  });

  it('turns a unique violation into a 409 built from the arguments', async () => {
    const call = new Example(prismaError('P2002')).rename('1', { name: 'North' });
    await expect(call).rejects.toEqual(new ConflictException('"North" already exists'));
  });

  it('accepts a constant message', async () => {
    await expect(new Example(prismaError('P2002')).create()).rejects.toEqual(
      new ConflictException('duplicate'),
    );
  });

  it.each([prismaError('P2025'), new NotFoundException('gone')])(
    'does not touch other errors (%s)',
    async (error) => {
      await expect(new Example(error).create()).rejects.toBe(error);
    },
  );
});
