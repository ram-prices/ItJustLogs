import { describe, expect, it } from 'vitest';
import { hiddenTiles, keepCount, moreLabel } from './sixMore';

describe('keepCount', () => {
  it('keeps everything that was visible when the tile fits after it', () => {
    expect(keepCount(5, () => true)).toBe(5);
  });

  it('hides leaves from the end until the tile fits', () => {
    expect(keepCount(5, (k) => k <= 3)).toBe(3);
  });

  it('is 0 when it fits after none, never negative', () => {
    expect(keepCount(4, () => false)).toBe(0);
    expect(keepCount(0, () => true)).toBe(0);
  });

  it('tries the largest first and stops at the first fit', () => {
    const tried: number[] = [];
    keepCount(4, (k) => {
      tried.push(k);
      return k === 2;
    });
    expect(tried).toEqual([4, 3, 2]);
  });
});

describe('hiddenTiles', () => {
  it('counts the tiles of the leaves past the kept ones', () => {
    // panels of 1, 2, 3 and 1 tiles: keeping two hides 4 tiles
    expect(hiddenTiles([1, 2, 3, 1], 2)).toBe(4);
  });

  it('is 0 when all are kept and everything when none is', () => {
    expect(hiddenTiles([1, 2, 3], 3)).toBe(0);
    expect(hiddenTiles([1, 2, 3], 0)).toBe(6);
  });
});

describe('moreLabel', () => {
  it('writes the count on the tile and in its name', () => {
    expect(moreLabel(12)).toEqual({ text: '+12', name: 'Show 12 more' });
    expect(moreLabel(1)).toEqual({ text: '+1', name: 'Show 1 more' });
  });
});
