/**
 * The 6★ history's "+N" tile (ui/sixMore.ts places it by measuring; this is the part that needs no DOM, tested in
 * sixMore.test.ts). A collapsed row shows two lines of tiles; the last visible slot of line 2 is a "+N" button, N the
 * tiles that are hidden. The row's "leaves" are what can be hidden whole, in strip order: each banner's panel when
 * grouped (a panel is never split), each tile otherwise.
 */

/**
 * How many leaves to keep so the "+N" tile fits: the largest `k` (from `from` down to 1) for which `fits(k)` says the
 * tile fits when leaves [0, k) are shown. Leaves from the end are hidden until it fits. 0 when it fits after none.
 */
export function keepCount(from: number, fits: (keep: number) => boolean): number {
  for (let k = from; k >= 1; k--) if (fits(k)) return k;
  return 0;
}

/** The tiles in the leaves that are hidden, given how many tiles each leaf holds and how many leaves are kept. */
export function hiddenTiles(tilesPerLeaf: readonly number[], keep: number): number {
  let n = 0;
  for (let i = Math.max(0, keep); i < tilesPerLeaf.length; i++) n += tilesPerLeaf[i];
  return n;
}

/** The "+N" tile's label and its accessible name. */
export const moreLabel = (hidden: number): { text: string; name: string } => ({ text: `+${hidden}`, name: `Show ${hidden} more` });
