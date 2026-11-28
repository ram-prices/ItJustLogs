import { canonicalPoolId, categoryOf } from './banners.ts';
import type { Category, Kind } from './types.ts';

/**
 * The 6★ history's containers and groups (ui/pages/kind.ts sixStrip). Pure, no DOM:
 * tested in sixStrip.test.ts.
 *
 * Banner types are kept apart in rows (containers), stacked in a fixed order.
 * Headhunting: Chartered, then RE-Factor reruns (they share Chartered's pity,
 * but have their own row and icon), then one row for the pools without a
 * rate-up guarantee: Basic, New Horizons, Joint and the unrecognised ones,
 * side by side. Rows can carry an icon (`LANE_ICON`). Arsenal: the
 * Issues, then the permanent pool. Inside a row each banner's tiles sit
 * together as one group (newest first, banners ordered by type, then by their
 * newest tile).
 */

/** What a tile needs to be placed: the kind, the pool its pull came from, and when. */
export interface StripEntry {
  kind: Kind;
  poolId: string;
  ts: number;
  seq: number;
}

/** One banner's tiles together, in strip order. `banner` is the canonical pool id. */
export interface StripGroup<T> {
  banner: string;
  category: Category;
  items: T[];
}

/** One row of the history: the banner types that share it, and their groups. */
export interface StripBox<T> {
  lane: Lane;
  categories: Category[];
  groups: StripGroup<T>[];
}

/** The rows, in the order they stack. */
export type Lane = 'chartered' | 'refactor' | 'basic' | 'limited' | 'constant';
const LANES: Lane[] = ['chartered', 'refactor', 'limited', 'basic', 'constant'];

/** The row a banner type goes in (RE-Factor reruns are Chartered for pity but get their own row, see `laneOf`). */
const LANE: Record<Category, Lane> = { chartered: 'chartered', limited: 'limited', basic: 'basic', newHorizons: 'basic', joint: 'basic', other: 'basic', constant: 'constant' };

/** A group's row: a RE-Factor Headhunting rerun (rerun_chr_*) sits apart from Chartered; display only, pity stays shared. */
const laneOf = (category: Category, banner: string): Lane => (category === 'chartered' && /^rerun_chr_/.test(banner) ? 'refactor' : LANE[category]);

/**
 * The icon left of a row: a file name in ef-assets `icons/banner-types/` (a white glyph, tinted by CSS; RE-Factor and
 * permanent are the game's own sprites, Chartered's is our drawing, its SVG next to it). A row without an entry
 * keeps the gutter empty so rows line up.
 */
export const LANE_ICON: Partial<Record<Lane, string>> = { chartered: 'chartered', refactor: 'refactor', basic: 'permanent' };

/** A row's accessible name (its icon's too): RE-Factor, else its banner types. */
export const laneTitle = (lane: Lane, categories: readonly Category[]): string => (lane === 'refactor' ? 'RE-Factor' : categories.map((c) => STRIP_TITLE[c]).join(', '));

/** Within a shared row, the order of its banner types. */
const TYPE_ORDER: Record<Category, number> = { chartered: 0, limited: 0, basic: 1, newHorizons: 2, joint: 3, other: 4, constant: 5 };

/** A banner type's short name (a row's accessible label; the page shows none for now). */
export const STRIP_TITLE: Record<Category, string> = {
  chartered: 'Chartered',
  basic: 'Basic',
  newHorizons: 'New Horizons',
  joint: 'Joint',
  other: 'Other',
  limited: 'Arsenal Issues',
  constant: 'Constant Issues',
};

/** Newest first, as the strip lists tiles; a ten-pull shares one time, so its order breaks the tie. */
export const newestFirst = (x: StripEntry, y: StripEntry): number => y.ts - x.ts || y.seq - x.seq;

/**
 * Lays the strip's tiles out. `items` must already be newest first. Every item
 * lands in exactly one group, every group in one row; no empty rows.
 */
export function arrangeStrip<T>(items: readonly T[], entry: (x: T) => StripEntry): StripBox<T>[] {
  // Banners in the order their newest tile appears (the input is newest first), tiles in input order.
  const byBanner = new Map<string, StripGroup<T>>();
  for (const x of items) {
    const e = entry(x);
    const banner = canonicalPoolId(e.poolId);
    const group = byBanner.get(banner);
    if (group) group.items.push(x);
    else byBanner.set(banner, { banner, category: categoryOf(e.kind, e.poolId), items: [x] });
  }
  const rows = new Map<Lane, StripGroup<T>[]>();
  for (const group of byBanner.values()) {
    const lane = laneOf(group.category, group.banner);
    rows.set(lane, [...(rows.get(lane) ?? []), group]);
  }
  return LANES.filter((l) => rows.has(l)).map((lane) => {
    // Stable: banners of one type stay newest first.
    const groups = rows.get(lane)!.sort((a, b) => TYPE_ORDER[a.category] - TYPE_ORDER[b.category]);
    return { lane, categories: [...new Set(groups.map((g) => g.category))], groups };
  });
}
