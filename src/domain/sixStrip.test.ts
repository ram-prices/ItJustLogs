import { describe, expect, it } from 'vitest';
import { arrangeStrip, LANE_ICON, laneTitle, newestFirst, STRIP_TITLE, type StripEntry } from './sixStrip';

/** A tile: its pool and when it dropped (the label says which tile it is in the assertions). */
const tile = (label: string, poolId: string, ts: number, kind: StripEntry['kind'] = 'char') => ({ label, kind, poolId, ts, seq: 0 });
const entry = (x: ReturnType<typeof tile>): StripEntry => x;
const newest = (xs: ReturnType<typeof tile>[]) => [...xs].sort(newestFirst);
const names = (gs: { items: { label: string }[] }[]) => gs.map((g) => g.items.map((x) => x.label).join(''));

describe('6★ strip rows', () => {
  const xs = newest([
    tile('a', 'special_1_4_1', 12),
    tile('b', 'standard', 11),
    tile('c', 'rerun_chr_yvonne', 10),
    tile('d', 'special_1_4_1', 9),
    tile('e', 'beginner', 8),
    tile('f', 'joint_1_2_1', 7),
    tile('g', 'standard', 6),
    tile('h', 'joint_1_1_1', 5),
    tile('i', 'mystery_pool', 4),
    tile('j', 'joint_1_2_1', 3),
  ]);
  const boxes = arrangeStrip(xs, entry);

  it('has a Chartered row, a RE-Factor row, then one shared row for the pools without a rate-up guarantee', () => {
    expect(boxes.map((b) => b.lane)).toEqual(['chartered', 'refactor', 'basic']);
    expect(boxes[2].categories).toEqual(['basic', 'newHorizons', 'joint', 'other']);
  });

  it('puts RE-Factor reruns in their own row under Chartered (the pity they share is not the row)', () => {
    expect(names(boxes[0].groups)).toEqual(['ad']);
    expect(names(boxes[1].groups)).toEqual(['c']);
    expect(boxes[1].categories).toEqual(['chartered']);
  });

  it('groups each banner together, newest first inside, side by side in the shared row: Basic, New Horizons, Joint, other', () => {
    expect(names(boxes[2].groups)).toEqual(['bg', 'e', 'fj', 'h', 'i']);
  });

  it('names rows and gives Chartered, RE-Factor and the permanent row an icon', () => {
    expect(boxes.map((b) => laneTitle(b.lane, b.categories))).toEqual(['Chartered', 'RE-Factor', 'Basic, New Horizons, Joint, Other']);
    expect(LANE_ICON).toEqual({ chartered: 'chartered', refactor: 'refactor', basic: 'permanent' });
  });

  it('keeps every tile exactly once', () => {
    expect(boxes.flatMap((b) => b.groups.flatMap((g) => g.items)).length).toBe(xs.length);
  });

  it('has no row for a type the player has nothing from', () => {
    const only = arrangeStrip(newest([tile('a', 'beginner', 2), tile('b', 'standard', 1)]), entry);
    expect(only.map((b) => b.lane)).toEqual(['basic']);
    expect(names(only[0].groups)).toEqual(['b', 'a']);
    expect(arrangeStrip([], entry)).toEqual([]);
  });

  it('keeps Issues together (the two spellings of a pool are one banner, reruns are Issues) and the permanent pool in its own row', () => {
    const ws = newest([
      tile('a', 'weaponbox_1_4_1', 9, 'weap'),
      tile('b', 'weaponbox_constant_1', 8, 'weap'),
      tile('c', 'weponbox_1_3_1', 7, 'weap'),
      tile('d', 'weponbox_1_4_1', 6, 'weap'),
      tile('e', 'rerun_wpn_arclight', 5, 'weap'),
    ]);
    const bs = arrangeStrip(ws, entry);
    expect(bs.map((b) => b.lane)).toEqual(['limited', 'constant']);
    expect(bs.map((b) => names(b.groups))).toEqual([['ad', 'c', 'e'], ['b']]);
  });

  it('has a short sentence-case name for every type', () => {
    expect(STRIP_TITLE.chartered).toBe('Chartered');
    for (const t of Object.values(STRIP_TITLE)) expect(t.length).toBeLessThan(20);
  });
});
