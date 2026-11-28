/**
 * The 6★ history's Group switch (and a row's "+N" / "Show less" tile, ui/sixMore.ts) redraws the strip with a View Transition (EXPERIMENT): the tiles that are in both views
 * glide to their new places, the ones that leave fade out and the ones that arrive fade in (the browser makes all three
 * from the old and new picture of each named tile), the rest of the page cross-fades. A browser without View
 * Transitions, or reduced motion (the OS setting or the site's Motion off), switches at once.
 *
 * Each tile carries `data-k`, its pull (kind.ts); for the length of the transition it gets that as its
 * `view-transition-name`, in the old view and in the new one. Rapid toggles: a newer transition skips the one still
 * playing (the browser's own rule), each change still runs in its turn, and the names are only cleared by the last.
 * The rows' icons are named too (by lane), so each slides with its row when the rows change height.
 */

const names = new Map<string, string>();
let latest = 0;

const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';

/** Gives every tile in the 6★ history a view-transition-name from its pull (a key seen twice gets its own). */
function nameTiles(): void {
  const seen = new Map<string, number>();
  for (const t of document.querySelectorAll<HTMLElement>('.six-section .six-item[data-k]')) {
    const base = t.dataset.k!;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const key = `${base}#${n}`;
    let id = names.get(key);
    if (!id) {
      id = `six-t${names.size}`;
      names.set(key, id);
    }
    t.style.setProperty('view-transition-name', id);
  }
  // Each row's icon is named by its lane, so it slides to where its row's first tile row now is, with the tiles.
  for (const i of document.querySelectorAll<HTMLElement>('.six-section .six-row-icon[data-lane]')) i.style.setProperty('view-transition-name', `six-i-${i.dataset.lane}`);
  // A row's "+N" and its "Show less" tile are one named element, so opening a row has the one glide into the other.
  document.querySelectorAll<HTMLElement>('.six-section .six-box').forEach((box, i) => {
    box.querySelector<HTMLElement>('.six-more')?.style.setProperty('view-transition-name', `six-m-${i}`);
  });
  // The Banners section under the strip slides with the strip's height instead of dissolving into its old place.
  document.querySelector<HTMLElement>('.six-section + .section')?.style.setProperty('view-transition-name', 'six-below');
}

const clearNames = (): void => {
  document.querySelectorAll<HTMLElement>('.six-section .six-item, .six-section .six-row-icon, .six-section .six-more, .six-section + .section').forEach((t) => t.style.removeProperty('view-transition-name'));
};

/** Runs `change` (which toggles the setting and redraws) inside a transition where there is one. */
export function switchSixView(change: () => void): void {
  const start = (document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; updateCallbackDone: Promise<void>; finished: Promise<void> } }).startViewTransition;
  if (typeof start !== 'function' || reduced()) return change();
  const mine = ++latest;
  nameTiles();
  const transition = start.call(document, () => {
    change();
    nameTiles();
  });
  // A transition skipped by a newer one rejects `ready` (and may reject the others): expected, not an error.
  const quiet = (): void => undefined;
  transition.ready.catch(quiet);
  transition.updateCallbackDone.catch(quiet);
  transition.finished
    .catch(quiet)
    .then(() => {
      if (mine === latest) clearNames();
    });
}
