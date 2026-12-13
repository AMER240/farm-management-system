import { argon2id, hash, verify } from 'argon2';
import { scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveScryptKey = promisify<string, string, number, Buffer>(scrypt);
const legacyScryptHash = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/;

export const hashPassword = (password: string): Promise<string> =>
  hash(password, { type: argon2id });

export const isLegacyPasswordHash = (storedHash: string): boolean =>
  legacyScryptHash.test(storedHash);

export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  const match = legacyScryptHash.exec(storedHash);
  if (match) {
    const [, salt, digest] = match;
    const expected = Buffer.from(digest, 'hex');
    const candidate = await deriveScryptKey(password, salt, expected.length);
    return timingSafeEqual(candidate, expected);
  }

  if (!storedHash.startsWith('$argon2id$')) return false;
  try {
    return await verify(storedHash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Spends the same Argon2 work as a real check when no account matches, so response
 * time does not reveal which emails are registered.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword('timing-equalization-placeholder');
  await verifyPassword(await dummyHash, password);
  return false;
}
