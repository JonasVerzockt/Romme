// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Account IDs, recovery codes, session tokens and password hashing.
 * Uses only Node's built-in crypto (Argon2id since Node 24.7).
 */
import { argon2, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

// ---------- account IDs ----------

const CONSONANTS = 'bdfgklmnprstvz';
const VOWELS = 'aeiou';

function syllable(): string {
  return CONSONANTS[randomInt(CONSONANTS.length)]! + VOWELS[randomInt(VOWELS.length)]!;
}

/**
 * Random, pronounceable account ID such as "bako-tiru-57".
 * 70^4 · 100 ≈ 2.4 billion combinations; collisions are retried on insert.
 */
export function generateAccountId(): string {
  const digits = String(randomInt(100)).padStart(2, '0');
  return `${syllable()}${syllable()}-${syllable()}${syllable()}-${digits}`;
}

// ---------- recovery codes ----------

/** 32 characters without 0/O/1/I → 5 bits each, 16 characters = 80 bits. */
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateRecoveryCode(): string {
  const chars = Array.from({ length: 16 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]!);
  return chars.join('').match(/.{4}/g)!.join('-');
}

// ---------- session tokens ----------

/** 256-bit random token; only its SHA-256 is stored. */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// ---------- password / recovery code hashing ----------

/** OWASP minimum for Argon2id: 19 MiB, 2 iterations, parallelism 1. */
export const ARGON2_PARAMS = { memoryKiB: 19456, passes: 2, parallelism: 1, tagLength: 32 } as const;

interface Argon2Params {
  memoryKiB: number;
  passes: number;
  parallelism: number;
  tagLength: number;
}

function argon2id(secret: string, salt: Buffer, p: Argon2Params): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: Buffer.from(secret.normalize('NFC'), 'utf8'),
        nonce: salt,
        memory: p.memoryKiB,
        passes: p.passes,
        parallelism: p.parallelism,
        tagLength: p.tagLength,
      },
      (err, key) => (err ? reject(err) : resolve(Buffer.from(key))),
    );
  });
}

const b64 = (b: Buffer) => b.toString('base64').replace(/=+$/, '');

/** Returns a PHC string: "$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>". */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await argon2id(secret, salt, ARGON2_PARAMS);
  const { memoryKiB: m, passes: t, parallelism: p } = ARGON2_PARAMS;
  return ['', 'argon2id', 'v=19', `m=${m},t=${t},p=${p}`, b64(salt), b64(hash)].join('$');
}

const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

/** Constant-time check of a secret against a stored PHC string. */
export async function verifySecret(stored: string, secret: string): Promise<boolean> {
  const m = PHC.exec(stored);
  if (!m) return false;
  const expected = Buffer.from(m[5]!, 'base64');
  const actual = await argon2id(secret, Buffer.from(m[4]!, 'base64'), {
    memoryKiB: Number(m[1]),
    passes: Number(m[2]),
    parallelism: Number(m[3]),
    tagLength: expected.length,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** True if a stored hash uses weaker parameters than today's and should be renewed. */
export function needsRehash(stored: string): boolean {
  const m = PHC.exec(stored);
  if (!m) return true;
  return Number(m[1]) < ARGON2_PARAMS.memoryKiB || Number(m[2]) < ARGON2_PARAMS.passes;
}

/** Used when an account does not exist, so the response time does not reveal it. */
let dummyHash: Promise<string> | undefined;
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashSecret(randomBytes(16).toString('hex'));
  return dummyHash;
}
