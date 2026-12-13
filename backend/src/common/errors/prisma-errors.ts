import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const isUniqueViolation = (e: unknown): e is Prisma.PrismaClientKnownRequestError =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

/** Re-throws Prisma unique violations as 409 with a readable message. */
export function rethrowUnique(e: unknown, message: string): never {
  if (isUniqueViolation(e)) throw new ConflictException(message);
  throw e;
}
