// SPDX-License-Identifier: AGPL-3.0-only
import { randomInt } from 'node:crypto';
import { PASSWORD_MIN_LENGTH } from '@romme/api';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/** Random temporary password, e.g. "kq7m-xa3p-9fhw-t2ne-cz", long enough for the password rule. */
export function generateTemporaryPassword(): string {
  const groups = Math.ceil((PASSWORD_MIN_LENGTH + 5) / 4); // 20 random characters
  return Array.from({ length: groups }, () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),
  ).join('-');
}
