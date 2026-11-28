import { EXPORTER_SOURCE, exporterParts, type ExporterPart } from './guide';
import { icon } from './components';
import { html, type Html } from './html';

/**
 * Settings' exporter script with what each part does beside it (`.xs`): code left, explanations right, each
 * explanation as tall as its code (or the code as tall as it, whichever is taller), so the two boxes scroll as
 * one. Hover, focus or a tap on either side lights up the pair. On phones the two boxes sit in one horizontal
 * scroll-snap row (`.xs-panes`), each the full width: a swipe (or the Code / Explanation toggle) moves between
 * them, and their vertical scroll stays in sync just the same.
 */

let parts: ExporterPart[] | null = null;

export function exporterBox(): Html {
  let ps: ExporterPart[];
  try {
    ps = parts ??= exporterParts();
  } catch {
    // A start line went missing (guide.test.ts catches that before a build): the script alone, as one part.
    ps = [{ title: '', text: '', code: EXPORTER_SOURCE.trim() }];
  }
  const explained = !!ps[0].title;
  return html`<div class="xs steps-code">
    <div class="xs-bar">
      ${explained
        ? html`<div class="toggle xs-switch" role="group" aria-label="Show">
            <button type="button" data-xs-panel="code" aria-pressed="true">Code</button>
            <button type="button" data-xs-panel="text" aria-pressed="false">Explanation</button>
          </div>`
        : ''}
      <button type="button" class="btn secondary sm xs-copy" data-action="copy-script">${icon('content_copy')}<span class="xs-copy-label">Copy</span></button>
    </div>
    <div class="xs-panes">
      <div class="xs-pane xs-code">
        <div class="xs-col">${ps.map(
          (p, i) => html`<div class="xs-sec" data-sec="${i}">
            <pre class="xs-in"><code>${p.code}</code></pre>
          </div>`,
        )}</div>
      </div>
      ${explained
        ? html`<div class="xs-pane xs-text" aria-label="What each part of the script does">
            <div class="xs-col">${ps.map(
              (p, i) => html`<div class="xs-sec" data-sec="${i}" tabindex="0">
                <div class="xs-in"><b>${p.title}</b><p>${p.text}</p></div>
              </div>`,
            )}</div>
          </div>`
        : ''}
    </div>
  </div>`;
}

/** A part's height without the height we set: its content plus the part's own padding. */
function natural(sec: HTMLElement): number {
  const inner = sec.querySelector<HTMLElement>('.xs-in');
  if (!inner) return 0;
  const cs = getComputedStyle(sec);
  return inner.getBoundingClientRect().height + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
}

function alignBox(box: HTMLElement): void {
  const code = box.querySelector<HTMLElement>('.xs-code');
  const text = box.querySelector<HTMLElement>('.xs-text');
  if (!code) return;
  const cs = [...code.querySelectorAll<HTMLElement>('.xs-sec')];
  const ts = text ? [...text.querySelectorAll<HTMLElement>('.xs-sec')] : [];
  const side = !!text && text.offsetParent !== null && ts.length === cs.length;
  cs.forEach((c, i) => {
    const t = ts[i];
    if (!side) {
      c.style.height = '';
      if (t) t.style.height = '';
      return;
    }
    const h = `${Math.max(natural(c), natural(t))}px`;
    if (c.style.height !== h) c.style.height = h;
    if (t.style.height !== h) t.style.height = h;
  });
  // The code box can have a horizontal scrollbar under it: give the other box the same room at the bottom,
  // so both scroll exactly as far.
  const codeCol = code.querySelector<HTMLElement>('.xs-col');
  const textCol = text?.querySelector<HTMLElement>('.xs-col');
  if (!codeCol || !textCol || !text) return;
  const extra = side ? code.offsetHeight - code.clientHeight - (text.offsetHeight - text.clientHeight) : 0;
  const pt = `${Math.max(0, extra)}px`;
  const pc = `${Math.max(0, -extra)}px`;
  if (textCol.style.paddingBottom !== pt) textCol.style.paddingBottom = pt;
  if (codeCol.style.paddingBottom !== pc) codeCol.style.paddingBottom = pc;
  showPanel(box);
}

let observer: ResizeObserver | undefined;

/** After each draw: line up the parts on both sides, and again whenever their content or the boxes resize. */
export function alignExporter(): void {
  const boxes = [...document.querySelectorAll<HTMLElement>('.xs')];
  observer?.disconnect();
  if (!boxes.length) return;
  observer ??= new ResizeObserver(() => document.querySelectorAll<HTMLElement>('.xs').forEach(alignBox));
  for (const box of boxes) {
    alignBox(box);
    box.querySelectorAll('.xs-in, .xs-pane').forEach((el) => observer!.observe(el));
  }
}

/** The box the player is scrolling; only its scrolling is passed on, so the copy's own scroll event isn't. */
let driver: HTMLElement | null = null;

function light(box: Element, id: string | null): void {
  box.querySelectorAll<HTMLElement>('.xs-sec').forEach((s) => s.classList.toggle('on', s.dataset.sec === id));
}

/** The part the pointer is over or that has focus in this box, if any. */
function current(box: Element): string | null {
  const el = box.querySelector<HTMLElement>('.xs-sec:hover') ?? (document.activeElement?.closest<HTMLElement>('.xs-sec') as HTMLElement | null);
  return el && box.contains(el) ? (el.dataset.sec ?? null) : null;
}

/** Phones: which of the two boxes the swipe row shows (the nearer one mid-swipe); marks it on the toggle. */
function showPanel(box: Element): void {
  const row = box.querySelector<HTMLElement>('.xs-panes');
  if (!row) return;
  const max = row.scrollWidth - row.clientWidth;
  const shown = max > 0 && row.scrollLeft > max / 2 ? 'text' : 'code';
  box.querySelectorAll<HTMLElement>('[data-xs-panel]').forEach((b) => {
    const on = String(b.dataset.xsPanel === shown);
    if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
  });
}

/** The Copy button's own word for a moment: "Copied" or "Not copied". */
function flashCopy(button: HTMLElement, ok: boolean): void {
  const label = button.querySelector('.xs-copy-label');
  const glyph = button.querySelector('.icon');
  if (!label || !glyph) return;
  label.textContent = ok ? 'Copied' : 'Not copied';
  glyph.textContent = ok ? 'check' : 'close';
  clearTimeout(Number(button.dataset.flash));
  button.dataset.flash = String(
    setTimeout(() => {
      label.textContent = 'Copy';
      glyph.textContent = 'content_copy';
    }, 2000),
  );
}

/**
 * Copies the script (only the script) for the Copy button. The Clipboard API exists only on secure pages (https,
 * localhost); on plain http (the dev server opened over the LAN) `navigator.clipboard` is undefined, so it falls
 * back to a hidden textarea and execCommand('copy'). If both fail, the code is selected so the player can copy it.
 */
export async function copyScript(button: HTMLElement): Promise<boolean> {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(EXPORTER_SOURCE);
      ok = true;
    }
  } catch {
    /* the old way below */
  }
  if (!ok) ok = execCopy(EXPORTER_SOURCE);
  if (!ok) selectCode(button.closest('.xs'));
  flashCopy(button, ok);
  return ok;
}

function execCopy(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  // Off-screen but not display:none (it couldn't be selected); 16px so iOS doesn't zoom in on it.
  ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;font-size:16px';
  const before = document.activeElement as HTMLElement | null;
  document.body.append(ta);
  ta.focus({ preventScroll: true });
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  before?.focus?.({ preventScroll: true });
  return ok;
}

/** Selects the code (and shows its box on phones) so the player can copy it by hand. */
function selectCode(box: Element | null): void {
  const col = box?.querySelector<HTMLElement>('.xs-code .xs-col');
  if (!box || !col) return;
  const row = box.querySelector<HTMLElement>('.xs-panes');
  if (row) row.scrollLeft = 0;
  const range = document.createRange();
  range.selectNodeContents(col);
  const sel = getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

export function installExporterView(): void {
  const take = (e: Event) => {
    const pane = (e.target as Element | null)?.closest?.<HTMLElement>('.xs-pane');
    if (pane) driver = pane;
  };
  for (const type of ['wheel', 'pointerdown', 'touchstart', 'keydown', 'focusin'] as const)
    document.addEventListener(type, take, { capture: true, passive: true });
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse') take(e);
    },
    { capture: true, passive: true },
  );

  document.addEventListener(
    'scroll',
    (e) => {
      const pane = e.target;
      if (!(pane instanceof HTMLElement)) return;
      if (pane.classList.contains('xs-panes')) return showPanel(pane.closest('.xs')!);
      if (!pane.classList.contains('xs-pane')) return;
      if (driver && !driver.isConnected) driver = null;
      if (driver && driver !== pane) return;
      const other = pane.closest('.xs')?.querySelector<HTMLElement>(pane.classList.contains('xs-code') ? '.xs-text' : '.xs-code');
      if (!other || other.offsetParent === null) return;
      if (Math.abs(other.scrollTop - pane.scrollTop) >= 0.5) other.scrollTop = pane.scrollTop;
    },
    { capture: true, passive: true },
  );

  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest?.<HTMLElement>('.xs [data-xs-panel]');
    const box = b?.closest('.xs');
    const row = box?.querySelector<HTMLElement>('.xs-panes');
    if (!row) return;
    const still = document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollTo({ left: b!.dataset.xsPanel === 'text' ? row.scrollWidth : 0, behavior: still ? 'auto' : 'smooth' });
  });

  document.addEventListener('pointerover', (e) => {
    const sec = (e.target as Element).closest?.<HTMLElement>('.xs .xs-sec');
    if (sec) light(sec.closest('.xs')!, sec.dataset.sec ?? null);
  });
  document.addEventListener('pointerout', (e) => {
    // A tap leaves its part lit until another part is tapped or focus moves on.
    if (e.pointerType === 'touch') return;
    const box = (e.target as Element).closest?.('.xs');
    if (box && !box.contains(e.relatedTarget as Node | null)) light(box, current(box));
  });
  document.addEventListener('focusin', (e) => {
    const sec = (e.target as Element).closest?.<HTMLElement>('.xs .xs-sec');
    if (sec) light(sec.closest('.xs')!, sec.dataset.sec ?? null);
  });
  document.addEventListener('focusout', (e) => {
    const box = (e.target as Element).closest?.('.xs');
    if (!box || (e.relatedTarget instanceof Element && e.relatedTarget.closest('.xs-sec') && box.contains(e.relatedTarget))) return;
    const hovered = box.querySelector<HTMLElement>('.xs-sec:hover');
    light(box, hovered?.dataset.sec ?? null);
  });
}
