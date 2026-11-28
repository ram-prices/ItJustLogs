import { hiddenTiles, keepCount, moreLabel } from '../domain/sixMore';

/**
 * The 6★ history's "+N" tile (EXPERIMENT, owner's pick): a row collapsed to two lines ends line 2 with a tile-sized
 * "+N" button (N = the tiles that are hidden); open, a "Show less" tile (expand_less) follows its last tile. Both are
 * buttons with `data-action="six-strip"` (app.ts toggles the row). Placed by measuring, after every draw and resize
 * (`layoutSixMore`, from app.ts markOverflow): the browser's layout says what fits, not the markup.
 *
 * A row's leaves are what can be hidden whole, in strip order: each banner's panel when grouped (a panel is never
 * split), each tile otherwise. Collapsed, the tile goes after the last leaf that is fully on lines 1-2; where it doesn't fit
 * there it goes inside that panel's last line, and failing that leaves are hidden from the end until it fits (their tiles
 * count in N). The hidden leaves are `display: none` (not just clipped), so keyboard and screen readers only reach what
 * is shown. A row whose tiles all fit in two lines gets no button.
 */

const HIDE = 'six-hide';

function button(kind: 'more' | 'less'): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `six-more ${kind}`;
  b.dataset.action = 'six-strip';
  const art = document.createElement('span');
  art.className = 'six-more-art';
  const gap = document.createElement('span');
  gap.className = 'six-more-gap';
  if (kind === 'less') {
    const ic = document.createElement('span');
    ic.className = 'icon';
    ic.setAttribute('aria-hidden', 'true');
    ic.textContent = 'expand_less';
    art.append(ic);
    b.title = 'Show less';
    b.setAttribute('aria-label', 'Show less');
    b.setAttribute('aria-expanded', 'true');
  } else b.setAttribute('aria-expanded', 'false');
  b.append(art, gap);
  return b;
}

function layoutBox(box: HTMLElement): void {
  const strip = box.querySelector<HTMLElement>('.six-strip');
  if (!strip) return;
  box.querySelectorAll('.six-more').forEach((e) => e.remove());
  strip.querySelectorAll(`.${HIDE}`).forEach((e) => e.classList.remove(HIDE));
  // Does it need the control at all? Judged as collapsed, so a row stays openable after a resize.
  const wasOpen = box.classList.contains('open');
  if (wasOpen) box.classList.remove('open');
  const over = strip.scrollHeight > strip.clientHeight + 1;
  if (wasOpen) box.classList.add('open');
  if (!over) return;
  const grouped = !!strip.querySelector('.six-run');
  const leaves = [...strip.querySelectorAll<HTMLElement>(grouped ? '.six-run' : '.six-item')];
  if (!leaves.length) return;
  if (wasOpen) {
    leaves[leaves.length - 1].after(button('less'));
    return;
  }
  const more = button('more');
  const clip = strip.getBoundingClientRect().bottom + 1;
  const fitsNow = (): boolean => more.getBoundingClientRect().bottom <= clip && strip.scrollHeight <= strip.clientHeight + 1;
  const visible = leaves.filter((l) => l.getBoundingClientRect().bottom <= clip).length;
  const tryAfter = (k: number): boolean => {
    leaves.forEach((l, i) => l.classList.toggle(HIDE, i >= k));
    more.remove();
    leaves[k - 1].after(more);
    if (fitsNow()) return true;
    if (grouped) {
      more.remove();
      leaves[k - 1].append(more);
      if (fitsNow()) return true;
    }
    more.remove();
    return false;
  };
  const counts = leaves.map((l) => (grouped ? l.querySelectorAll('.six-item').length : 1));
  const keep = keepCount(Math.max(visible, 1), tryAfter);
  let hidden: number;
  if (keep >= 1) hidden = hiddenTiles(counts, keep);
  else {
    // Even the first leaf leaves no room (it is taller than the collapsed row): show it clipped, as before, the tile pinned
    // to the row's bottom right corner.
    leaves.forEach((l, i) => l.classList.toggle(HIDE, i >= 1));
    more.classList.add('pin');
    strip.append(more);
    hidden = hiddenTiles(counts, 1) + [...leaves[0].querySelectorAll('.six-item')].filter((t) => t.getBoundingClientRect().bottom > clip).length;
  }
  if (hidden < 1) {
    more.remove();
    leaves.forEach((l) => l.classList.remove(HIDE));
    return;
  }
  const { text, name } = moreLabel(hidden);
  more.querySelector('.six-more-art')!.textContent = text;
  more.title = name;
  more.setAttribute('aria-label', name);
}

/** (Re)places every row's "+N" / "Show less" tile and hides what is beyond the two lines. Call after a draw or resize. */
export function layoutSixMore(): void {
  for (const box of document.querySelectorAll<HTMLElement>('.six-box')) layoutBox(box);
}

/** The first thing a row's expand has just shown that can take focus, from what was hidden before (`first`). */
export function focusableIn(first: Element | null): HTMLElement | null {
  if (!first) return null;
  if (first instanceof HTMLAnchorElement) return first;
  return first.querySelector<HTMLElement>('a[href], button');
}
