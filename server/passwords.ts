import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

/** No 0/O or 1/I/L, so a password copied by hand still works. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Twelve random characters in three groups, such as K7MP-4XQR-T9WD. */
export const createPassword = () =>
  Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')).join('-');

/** People may leave out the dashes, add spaces or type in lower case. */
const canonical = (password: string) => password.toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(canonical(password), salt, 32)).toString('hex')}`;
}

export async function passwordMatches(password: string, stored: string | null) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':').map((part) => Buffer.from(part, 'hex')) as [Buffer, Buffer];
  return timingSafeEqual(await derive(canonical(password), salt, 32), hash);
}
