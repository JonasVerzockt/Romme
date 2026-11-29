import { describe, expect, it } from 'vitest';
import { AccountId, DisplayName, looksLikeOwnerBadge, MeResponse, nameKey, Password, RecoveryCode, RegisterRequest } from './index';

describe('account schemas', () => {
  it('normalises account IDs', () => {
    expect(AccountId.parse(' Bako-Tiru-57 ')).toBe('bako-tiru-57');
    expect(AccountId.safeParse('bako-tiru-5').success).toBe(false);
    expect(AccountId.safeParse('bako_tiru_57').success).toBe(false);
  });

  it('normalises recovery codes', () => {
    expect(RecoveryCode.parse('abcd efgh jkmn pqrs')).toBe('ABCD-EFGH-JKMN-PQRS');
    expect(RecoveryCode.parse('ABCDEFGHJKMNPQRS')).toBe('ABCD-EFGH-JKMN-PQRS');
    expect(RecoveryCode.safeParse('ABCD-EFGH-JKMN-PQR0').success).toBe(false); // 0 not used
    expect(RecoveryCode.safeParse('ABCD').success).toBe(false);
  });

  it('checks display names (3–16 characters, trimmed)', () => {
    expect(DisplayName.parse('  Jonas  ')).toBe('Jonas');
    expect(DisplayName.parse('Anna  Lena')).toBe('Anna Lena');
    expect(DisplayName.safeParse('Jo').success).toBe(false);
    expect(DisplayName.parse('JonasVerzockt')).toBe('JonasVerzockt');
    expect(DisplayName.parse('Sechzehn Zeichen')).toBe('Sechzehn Zeichen');
    expect(DisplayName.safeParse('Siebzehn Zeichen!').success).toBe(false);
    expect(DisplayName.parse('Jürgen 👍')).toBe('Jürgen 👍'); // code points, not UTF-16 units
    expect(DisplayName.safeParse('Tab\tName').success).toBe(true); // whitespace collapsed
    expect(DisplayName.safeParse('Bad\u0007Nam').success).toBe(false);
  });

  it('requires passwords of 15–128 characters', () => {
    expect(Password.safeParse('a'.repeat(14)).success).toBe(false);
    expect(Password.safeParse('a'.repeat(15)).success).toBe(true);
    expect(Password.safeParse('a'.repeat(129)).success).toBe(false);
    expect(RegisterRequest.safeParse({ displayName: 'Anna', password: 'kurz' }).success).toBe(false);
  });
});

describe('owner name protection', () => {
  it('folds case, accents, look-alikes and punctuation', () => {
    const key = nameKey('Jonas');
    for (const n of ['jonas', 'JONAS', 'J0nas', 'Jönas', 'Jonas!', 'J o n a s', 'Јonas', 'Ｊｏｎａｓ']) {
      expect(nameKey(n), n).toBe(key);
    }
    expect(nameKey('Jonah')).not.toBe(key);
    expect(nameKey('Lisa')).toBe(nameKey('Iisa'));
  });

  it('detects names that imitate the badge', () => {
    for (const n of ['Betreiber', 'betreiber1', 'B3TREIBER', 'Anna ✓', 'Anna ✔', 'Operator', 'Owner']) {
      expect(looksLikeOwnerBadge(n), n).toBe(true);
    }
    for (const n of ['Anna', 'Jonas', 'Bettina']) expect(looksLikeOwnerBadge(n), n).toBe(false);
  });

  it('treats a missing role (older servers) as a normal account', () => {
    expect(MeResponse.parse({ accountId: 'a', displayName: 'b', createdAt: 'c' }).role).toBe('user');
  });
});
