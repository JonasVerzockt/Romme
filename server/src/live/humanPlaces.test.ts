// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { humanPlaces } from './socket';

describe('ranking with computer opponents (3.9.0)', () => {
  it('only the places of the people among each other count', () => {
    expect(
      humanPlaces([
        { accountId: null, place: 1, bot: 'hard' },
        { accountId: 'anna', place: 2 },
        { accountId: null, place: 3, bot: 'easy' },
        { accountId: 'ben', place: 4 },
        { accountId: 'cem', place: 4 },
      ]),
    ).toEqual([
      { userId: 'anna', place: 1 },
      { userId: 'ben', place: 2 },
      { userId: 'cem', place: 2 },
    ]);
  });
});
