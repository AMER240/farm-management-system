import { rethrowUnique } from './prisma-errors';

type AsyncMethod<Args extends unknown[], Result> = (...args: Args) => Promise<Result>;

/**
 * Method decorator that turns a Prisma unique violation (P2002) into a 409 with
 * a readable message. Every other error, including Nest HTTP exceptions, passes
 * through unchanged.
 *
 * The message is a constant or is built from the arguments of the call:
 *
 *   @ConflictOnUnique((dto: CreateFieldDto) => `A field named "${dto.name}" already exists`)
 *   async create(dto: CreateFieldDto) { ... }
 */
export function ConflictOnUnique<Args extends unknown[]>(
  message: string | ((...args: Args) => string),
) {
  return <Result>(
    _target: object,
    _key: string | symbol,
    descriptor: TypedPropertyDescriptor<AsyncMethod<Args, Result>>,
  ): void => {
    const original = descriptor.value!;
    descriptor.value = async function (this: unknown, ...args: Args): Promise<Result> {
      try {
        return await original.apply(this, args);
      } catch (e) {
        rethrowUnique(e, typeof message === 'string' ? message : message(...args));
      }
    };
  };
}
