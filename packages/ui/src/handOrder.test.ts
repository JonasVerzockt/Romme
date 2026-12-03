import { play } from '@romme/core';
import { describe, expect, it } from 'vitest';
import { arrangeHand, MAX_HAND_ORDERS, moveCard, rememberOrder } from './handOrder';

describe('own hand order', () => {
  const hand = [40, 3, 77, 12];

  it('sorts automatically unless the own order is chosen', () => {
    expect(arrangeHand(hand, 'suit', [12, 3, 40, 77])).toEqual(play.sortHand(hand, 'suit'));
    expect(arrangeHand(hand, 'rank', undefined)).toEqual(play.sortHand(hand, 'rank'));
  });

  it('starts from the suit order when nothing is saved for this hand', () => {
    expect(arrangeHand(hand, 'custom', undefined)).toEqual(play.sortHand(hand, 'suit'));
  });

  it('keeps the saved order, drops played cards and puts new cards at the right end', () => {
    expect(arrangeHand([40, 3, 77, 12, 99], 'custom', [12, 55, 3, 40, 77])).toEqual([12, 3, 40, 77, 99]);
  });

  it('moves one card', () => {
    expect(moveCard([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
    expect(moveCard([1, 2, 3, 4], 3, 0)).toEqual([4, 1, 2, 3]);
    expect(moveCard([1, 2, 3, 4], 1, 99)).toEqual([1, 3, 4, 2]);
    expect(moveCard([1, 2], 5, 0)).toEqual([1, 2]);
  });

  it('keeps the newest orders only', () => {
    let list = rememberOrder([], 'a', [1]);
    list = rememberOrder(list, 'b', [2]);
    list = rememberOrder(list, 'a', [3]);
    expect(list).toEqual([
      { key: 'a', order: [3] },
      { key: 'b', order: [2] },
    ]);
    for (let i = 0; i < 20; i++) list = rememberOrder(list, `k${i}`, [i]);
    expect(list).toHaveLength(MAX_HAND_ORDERS);
    expect(list[0]!.key).toBe('k19');
  });
});
