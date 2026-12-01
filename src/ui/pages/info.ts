import type { Analysis } from '../../domain/analyze';
import { extrasOf, MAX_COPIES, MAX_POTENTIAL, ownedItems, type Acquisition, type ExtraCopy, type Owned } from '../../domain/owned';
import type { Kind } from '../../domain/types';
import { canonicalPoolId, categoryOf } from '../../domain/banners';
import { WEAPON_PITY_SETS } from '../../domain/analyze';
import { scheduleLinks, type Schedule } from '../../domain/schedule';
import { SITE_URL } from '../../domain/share';
import {
  fmtSkillValue,
  itemShortLinks,
  itemSlugs,
  parseMarkup,
  shortLinkOf,
  splitPlaceholders,
  type ShortTarget,
  type WikiAttribution,
  type WikiOperatorFile,
  type WikiPreviewFile,
  type WikiWeaponFile,
  wikiId,
} from '../../domain/wiki';
import { state } from '../../state';
import { loadWikiFile } from '../../store';
import { badge, elementIcon, heroGlow, icon, iconOf, itemImg, stars, emptyState } from '../components';
import { fmtDate, html, raw, type Html } from '../html';
import { TOKEN_GLYPH } from '../tokenGlyph';

/**
 * Shared pieces of the info pages (operator.ts, weapon.ts): wiki data loading,
 * wiki text, the credit line, the rank slider and the "Pull history" panel that
 * ties the page to the player's imported history.
 */

/** Where each kind lives: /database/operators, /banner/headhunting. */
const DATABASE_PATH: Record<Kind, string> = { char: 'operators', weap: 'arsenals' };
const BANNER_PATH: Record<Kind, string> = { char: 'headhunting', weap: 'arsenal' };
/** What the banners view of each kind is called (its side tab and title). */
const BANNERS_LABEL: Record<Kind, string> = { char: 'Headhunting', weap: 'Issues' };
const WIKI_FILE: Record<Kind, string> = { char: 'operators.json', weap: 'weapons.json' };

/** Link to an item's info page (/database/operators/chen-qianyu), or the list of all of them. */
export const infoHref = (kind: Kind, id?: string): string =>
  `/database/${DATABASE_PATH[kind]}${id ? `/${encodeURIComponent(slugsOf(kind)?.byId.get(kind === 'char' ? wikiId(id) : id) ?? id)}` : ''}`;

/** Link to one of the player's banners (/banner/headhunting/hues-of-passion), or the list of them. */
export const bannerHref = (kind: Kind, poolId?: string): string =>
  `/banner/${BANNER_PATH[kind]}${poolId ? `/${encodeURIComponent(bannerSlugs(state.schedule).byPool.get(canonicalPoolId(poolId)) ?? poolId)}` : ''}`;

const slugCache = new Map<Kind, { items: object; pre: object | null; bySlug: Map<string, string>; byId: Map<string, string> }>();

/**
 * The name slugs of every item of `kind` (wiki data, then unreleased ones from
 * the previews), once its wiki file is in. With `redraw` it starts loading
 * the files (redrawing when done); without, it only uses what's loaded, and
 * links keep the id until then (the router turns those into slugs).
 */
export function slugsOf(kind: Kind, redraw?: () => void): { bySlug: Map<string, string>; byId: Map<string, string> } | null {
  const items = (redraw ? wikiFile<WikiOperatorFile & WikiWeaponFile>(WIKI_FILE[kind], redraw) : files.get(WIKI_FILE[kind]))?.data as
    | (WikiOperatorFile & WikiWeaponFile)
    | null
    | undefined;
  if (!items) return null;
  const all = kind === 'char' ? items.operators : items.weapons;
  const pre = (redraw ? previewsOf(redraw) : (files.get('previews.json')?.data as WikiPreviewFile | undefined)) ?? null;
  let c = slugCache.get(kind);
  if (!c || c.items !== all || c.pre !== pre) {
    const bySlug = itemSlugs({ ...(kind === 'char' ? pre?.operators : pre?.weapons), ...all }, kind);
    const byId = new Map<string, string>();
    for (const [slug, id] of bySlug) if (!byId.has(id)) byId.set(id, slug);
    slugCache.set(kind, (c = { items: all, pre, bySlug, byId }));
  }
  return c;
}

/** Whether the previews are still loading (an unreleased item's slug may be in them). */
export const previewsLoading = (): boolean => {
  const f = files.get('previews.json');
  return !!f && !f.data && !f.failed;
};

const bannerSlugCache = new WeakMap<Schedule, { bySlug: Map<string, string>; byPool: Map<string, string> }>();

/** Each scheduled banner's name slug (as its /banners/<name> link has it) ↔ its pool id. */
export function bannerSlugs(s: Schedule): { bySlug: Map<string, string>; byPool: Map<string, string> } {
  let c = bannerSlugCache.get(s);
  if (!c) {
    c = { bySlug: new Map(), byPool: new Map() };
    for (const [item, path] of scheduleLinks(s)) {
      const poolId = 'poolId' in item && item.poolId ? canonicalPoolId(item.poolId) : null;
      if (!poolId || !path.startsWith('/banners/')) continue;
      const slug = path.slice('/banners/'.length);
      c.bySlug.set(slug, poolId);
      c.byPool.set(poolId, slug);
    }
    bannerSlugCache.set(s, c);
  }
  return c;
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

interface Loaded<T> {
  data: T | null;
  failed: boolean;
}
const files = new Map<string, Loaded<unknown> & { loading: boolean; waiting: Set<() => void> }>();

/**
 * The wiki file if it's loaded; starts loading it if not, and redraws (with
 * every `redraw` asked for while it loaded) when it's in. A failure redraws
 * once (loading → failed); while the file is still failing (loadWikiFile
 * negative-caches the rejection for a minute) redraws don't, so a bad file
 * can't redraw the page on every redraw.
 */
export function wikiFile<T>(file: string, redraw: () => void, dir = 'wiki'): Loaded<T> {
  const key = dir === 'wiki' ? file : `${dir}/${file}`;
  let f = files.get(key);
  if (!f) files.set(key, (f = { data: null, failed: false, loading: false, waiting: new Set() }));
  if (!f.data) f.waiting.add(redraw);
  if (!f.data && !f.loading) {
    const entry = f;
    entry.loading = true;
    const wasFailed = entry.failed;
    const settle = (redrawNow: boolean) => {
      entry.loading = false;
      // Always clear (a repeated failure can't grow it); a later success is
      // always preceded by a call that re-adds the current redraws.
      const fns = [...entry.waiting];
      entry.waiting.clear();
      if (redrawNow) fns.forEach((fn) => fn());
    };
    loadWikiFile<T>(file, dir).then(
      (d) => {
        entry.data = d;
        entry.failed = false;
        settle(true);
      },
      () => {
        entry.failed = true;
        settle(!wasFailed);
      },
    );
  }
  return f as Loaded<T>;
}

const linkCache = new WeakMap<object, { weps: object; pre: object | null; map: Map<string, ShortTarget> }>();

/**
 * Every short link (/si, /lunar-calling), once both wiki files are in; starts
 * loading them (redrawing when done) if not. `map` null while loading.
 */
export function shortLinkMap(redraw: () => void): { map: Map<string, ShortTarget> | null; failed: boolean } {
  const ops = wikiFile<WikiOperatorFile>('operators.json', redraw);
  const weps = wikiFile<WikiWeaponFile>('weapons.json', redraw);
  const pre = previewsOf(redraw);
  if (!ops.data || !weps.data) return { map: null, failed: ops.failed || weps.failed };
  let c = linkCache.get(ops.data);
  if (!c || c.weps !== weps.data || c.pre !== pre) {
    // Unreleased operators and weapons get theirs too (/argent-flow); the wiki's names come first.
    const map = itemShortLinks({ ...pre?.operators, ...ops.data.operators }, { ...pre?.weapons, ...weps.data.weapons });
    linkCache.set(ops.data, (c = { weps: weps.data, pre, map }));
  }
  return { map: c.map, failed: false };
}

/**
 * The version guide's previews of unreleased operators and weapons, once
 * loaded (null until then, or if they can't be: pages don't wait on them).
 */
export function previewsOf(redraw: () => void): WikiPreviewFile | null {
  return wikiFile<WikiPreviewFile>('previews.json', redraw).data;
}

/**
 * The banner an unreleased operator or weapon is the rate-up of, with a
 * button to its page (`/banners/<name>`, which opens Home at its card) once
 * the schedule has it.
 */
export function rateUpCard(banner: { name: string | null; poolId: string | null }): Html {
  if (!banner.name) return html``;
  const links = scheduleLinks(state.schedule);
  const b = state.schedule.banners.find((x) => (banner.poolId && x.poolId === banner.poolId) || x.name.trim().toLowerCase() === banner.name!.trim().toLowerCase());
  const href = b ? links.get(b) : undefined;
  return html`<div class="card"><div class="card-body rate-up-card">
    <span class="copy-14">Rate-up on <b>${banner.name}</b>.</span>
    ${href ? html`<a class="btn secondary sm" href="${href}">${icon('event')}Go to banner</a>` : ''}
  </div></div>`;
}

/** The "Coming soon" page of an operator or weapon the wiki doesn't have yet. */
export function previewPage(
  kind: Kind,
  id: string,
  p: { name: string; rarity: number },
  facts: [string, Html | string | null][],
  tags: string[],
  about: Html,
  attribution: WikiPreviewFile['attribution'],
): Html {
  return html`<section class="wiki-hero${kind === 'weap' ? ' weapon' : ''}">
      ${heroGlow(kind, id)}
      <div class="container wiki-hero-inner">
        ${itemImg(kind, id, 'wiki-hero-portrait')}
        <div class="min0 wiki-hero-text">
          ${crumbs(kind, p.name)}
          <div class="wiki-stars" style="color:var(--r${p.rarity})" aria-label="${p.rarity} star">${stars(p.rarity)}</div>
          <h1 class="heading-32">${p.name} ${badge('Unreleased', 'amber')}</h1>
          <div class="wiki-facts">
            ${facts.filter(([, v]) => v).map(([label, v]) => html`<span class="wiki-fact"><span class="wiki-fact-label">${label}</span>${v}</span>`)}
          </div>
          ${tags.length ? html`<div class="wiki-tags">${tags.map((t) => badge(t, 'outline'))}</div>` : ''}
        </div>
        <div class="row wiki-hero-link">${copyLinkButton(id)}</div>
      </div>
    </section>
    <main class="container fade-in wiki-page">
      ${about}
      <p class="copy-13 secondary wiki-note">Not released yet: this is what the official version guide shows. Stats, skills${kind === 'char' ? ', talents' : ''} and Potential arrive from the wiki after release.</p>
      <p class="wiki-credit copy-13">${icon('menu_book')}<span>From the ${external(attribution.url, attribution.source)}, ${attribution.fetched}.</span></p>
    </main>`;
}

/** Copy-link button for an item's short link, when it has one and the links are known. */
export function copyLinkButton(id: string): Html {
  const map = shortLinkMap(() => {}).map;
  const slug = map && shortLinkOf(map, id);
  if (!slug) return html``;
  const url = `${SITE_URL}/${slug}`;
  return html`<button class="btn secondary sm" data-action="copy-link" data-value="${url}" title="${url.replace('https://', '')}">${icon('link')}<span class="hide-sm">Copy link</span></button>`;
}

let ownedCache: { a: Analysis | null; extras: ExtraCopy[]; maps: Partial<Record<Kind, Map<string, Owned>>> } | null = null;

/**
 * The player's copies of every item of `kind`: pulls, rewards and the extra
 * copies from Settings. Null only with neither an import nor any extras.
 */
export function ownedOf(a: Analysis | null, kind: Kind): Map<string, Owned> | null {
  const extras = extrasOf(state.settings);
  if (!a && !extras.length) return null;
  if (ownedCache?.a !== a || ownedCache.extras !== extras) ownedCache = { a, extras, maps: {} };
  return (ownedCache.maps[kind] ??= ownedItems(a, kind, extras));
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** A value that follows the rank slider. */
const ranked = (ranks: string[], rank: number): Html =>
  html`<span class="num" data-ranks="${ranks.join('|')}">${ranks[Math.min(rank, ranks.length) - 1] ?? '–'}</span>`;

/** Wiki text with {n} placeholders filled from `values` (weapon skills). */
function filled(text: string, values: number[][] | undefined, rank: number): Html | string {
  if (!values || !/\{\d+\}/.test(text)) return text;
  return html`${splitPlaceholders(text).map((p) => (typeof p === 'number' ? ranked((values[p] ?? []).map(fmtSkillValue), rank) : p))}`;
}

/** Wiki markup → escaped HTML (bold, highlights, line breaks). */
/** Marks in wiki text that are one element's: its DMG ("Cryo DMG"), its Infliction, its reaction. */
const MARK_ELEMENT: Record<string, string> = { phys: 'Physical', elec: 'Electric', heat: 'Heat', cryo: 'Cryo', nature: 'Nature' };
const REACTION_ELEMENT: [RegExp, string][] = [
  [/^(Heat|Cryo|Nature|Electric|Physical)\b/, ''],
  [/Combustion/, 'Heat'],
  [/Electrification/, 'Electric'],
  [/Solidification/, 'Cryo'],
  [/Corrosion/, 'Nature'],
];
function elementOf(cls: string, text: string): string | null {
  if (MARK_ELEMENT[cls]) return MARK_ELEMENT[cls];
  if (cls !== 'key') return null;
  for (const [re, el] of REACTION_ELEMENT) {
    const m = text.match(re);
    if (m) return el || m[1];
  }
  return null;
}

export function rich(s: string, values?: number[][], rank = 1): Html {
  return html`${parseMarkup(s).map((seg) => {
    switch (seg.kind) {
      case 'bold':
        return html`<b>${filled(seg.text, values, rank)}</b>`;
      case 'mark': {
        // An element's DMG, Infliction, Amp or reaction gets that element's icon and colour.
        const el = elementOf(seg.cls, seg.text);
        const cls = el ? el.toLowerCase() : seg.cls.replace(/\W/g, '');
        return html`<span class="wk wk-${cls}">${el ? elementIcon(el) : ''}${filled(seg.text, values, rank)}</span>`;
      }
      case 'break':
        return html`<br />`;
      default:
        return filled(seg.text, values, rank);
    }
  })}`;
}

export const external = (href: string, label: string | Html): Html => html`<a href="${href}" target="_blank" rel="noopener">${label}</a>`;

/** CC BY-SA 4.0 asks for credit wherever the data shows. */
export function credit(a: WikiAttribution, page?: string): Html {
  return html`<p class="wiki-credit copy-13">
    ${icon('menu_book')}
    <span>Data from ${external(page ?? a.url, a.source)}, ${external(a.licenseUrl, a.license)}. Snapshot of ${a.fetched}.</span>
  </p>`;
}

/**
 * The footer for an operator whose numbers the wiki has no set for yet: read
 * from the game's own tables (the EndfieldData dump) by ef-assets'
 * scripts/operator-from-game.py, in wiki/operators-game.json. `wiki`: the
 * entry also shows text from the operator's wiki page (profile, tags), which
 * CC BY-SA asks to credit too.
 */
export function gameCredit(wiki?: { attribution: WikiAttribution; page?: string }): Html {
  const game = external('https://git.escartem.moe/Endfield/EndfieldData', 'EndfieldData');
  return html`<p class="wiki-credit copy-13">
    ${icon('menu_book')}
    <span>${wiki
      ? html`Data from the game's tables (${game}) and ${external(wiki.page ?? wiki.attribution.url, wiki.attribution.source)}, ${external(wiki.attribution.licenseUrl, wiki.attribution.license)}. Snapshot of ${wiki.attribution.fetched}.`
      : html`Data from the game's tables (${game}).`}</span>
  </p>`;
}

/** Operators › Headhunting, Arsenal › Issues: the banners pages' breadcrumbs. */
/** Database › Operators › Si (an item's page), or Database › Operators (the list). */
export function crumbs(kind: Kind, name?: string): Html {
  const list = kind === 'char' ? 'Operators' : 'Arsenals';
  return html`<nav class="breadcrumb wiki-crumbs" aria-label="Breadcrumb">
    <a href="/database">Database</a>${icon('chevron_right')}
    ${name ? html`<a href="${infoHref(kind)}">${list}</a>${icon('chevron_right')}<span class="wiki-em">${name}</span>` : html`<span class="wiki-em">${list}</span>`}
  </nav>`;
}

/** Loading, failed and not-found states. */
export function statusPage(kind: Kind, title: string, message: Html | string): Html {
  return html`<div class="page-header"><div class="container page-header-inner"><div class="min0">${crumbs(kind)}<h1 class="heading-32">${title}</h1></div></div></div>
    <main class="container fade-in"><div class="card"><div class="empty"><p class="copy-14 secondary">${message}</p></div></div></main>`;
}

export function loadingOrFailed(kind: Kind, title: string, failed: boolean): Html {
  return failed
    ? statusPage(kind, title, html`Couldn't load the data. Check your connection and reload, or read it on ${external('https://endfield.wiki.gg/', 'endfield.wiki.gg')}.`)
    : statusPage(kind, title, 'Loading…');
}

// ---------------------------------------------------------------------------
// Rank slider: values follow it in place, no redraw
// ---------------------------------------------------------------------------

const ranks = new Map<string, number>();

/** The rank a slider is at (`start`, else `max`, until moved). */
export const sliderRank = (key: string, max: number, start = max): number => Math.min(ranks.get(key) ?? start, max);

/**
 * A rank slider. Moving it updates the values in its `[data-rank-scope]`
 * (one weapon skill), or on the whole page when it has none.
 */
export function rankSlider(key: string, max: number, rank = sliderRank(key, max)): Html {
  return html`<label class="wiki-rank label-13 secondary">
    <span>Rank</span>
    <input type="range" min="1" max="${max}" value="${rank}" data-wiki-rank="${key}" aria-label="Skill rank" />
    <span class="num wiki-em wiki-rank-value">${rank}</span>
  </label>`;
}

/** Collapsible rows (skills, talents, Potentials) the player opened; kept across redraws. */
const openRows = new Set<string>();

/**
 * One collapsible row in a `.wiki-accs` card: `head` always shows, `body`
 * when opened. `key` must be unique on the page (it keeps the row open
 * across redraws).
 */
export function accordion(key: string, head: Html, body: Html): Html {
  return html`<details class="wiki-acc" data-row="${key}" ${raw(openRows.has(key) ? 'open' : '')}>
    <summary>${head}<span class="wiki-acc-chev">${icon('chevron_right')}</span></summary>
    <div class="wiki-acc-body">${body}</div>
  </details>`;
}

export function installWikiControls(): void {
  // 'toggle' doesn't bubble.
  document.addEventListener(
    'toggle',
    (e) => {
      const el = e.target as HTMLDetailsElement;
      const key = el.dataset?.row;
      if (!key) return;
      if (el.open) openRows.add(key);
      else openRows.delete(key);
    },
    true,
  );
  document.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (!el.matches?.('[data-wiki-rank]')) return;
    const rank = Number(el.value) || 1;
    ranks.set(el.dataset.wikiRank!, rank);
    el.parentElement?.querySelector('.wiki-rank-value')?.replaceChildren(String(rank));
    const scope = el.closest('[data-rank-scope]');
    // A weapon skill's slider also updates the rank shown on its row.
    scope?.closest('.wiki-acc')?.querySelector('.wiki-acc-rank')?.replaceChildren(String(rank));
    for (const v of (scope ?? document).querySelectorAll<HTMLElement>('[data-ranks]')) {
      const list = v.dataset.ranks!.split('|');
      v.textContent = list[Math.min(rank, list.length) - 1] ?? '–';
    }
  });
}

/** One pip per Potential level (each duplicate), P0 to P5. */
/**
 * The player's current Potential as the game draws it: the star, a stroke per
 * Potential (white) and the next one in yellow; the diamond pips until the
 * icons are in. Hard to read on its own, so only beside the level written
 * out ("P3", as in Pull history) or as decoration (Home's Character card).
 */
export function potentialStar(potential: number, cls = 'pot-star'): Html {
  const level = `P${Math.max(potential, 0)}`;
  const src = iconOf('potential', `Potential ${Math.max(potential, 0)}`);
  return src ? html`<img class="${cls}" src="${src}" alt="${level}" title="Your Potential: ${level}" />` : pips(potential);
}

function pips(potential: number): Html {
  return html`<span class="wiki-pips" role="img" aria-label="P${Math.max(potential, 0)} of P${MAX_POTENTIAL}">
    ${Array.from({ length: MAX_POTENTIAL }, (_, i) => html`<i class="${i < potential ? 'on' : ''}"></i>`)}
  </span>`;
}

// ---------------------------------------------------------------------------
// Pull history
// ---------------------------------------------------------------------------

const OUTCOME: Record<string, Html> = {
  won: badge('Won', 'green'),
  lost: badge('Lost', 'red'),
  guaranteed: badge('Guaranteed', 'blue'),
};

/**
 * What the player's history says about this item: copies, Potential, where
 * each copy came from. `a` null = no import yet.
 */
/** The player's copies of an item; `potentials` (what each Potential does) sits beside the list of copies. */
/** Hard pity where a copy was pulled: 80, 40 on New Horizons, and for weapons 4 sets. */
const pityMax = (kind: Kind, poolId: string): number => (kind === 'weap' ? WEAPON_PITY_SETS : categoryOf(kind, poolId) === 'newHorizons' ? 40 : 80);

/**
 * Where a copy came from: its pull (or, for weapons, set) number in the pull
 * list's grey (`pull-no`), and for 6★ its pity ("53/80"); "Free", a reward,
 * "Not a pull". Pity only matters for 6★, so lower rarities don't show it.
 */
function copyAt(kind: Kind, x: Acquisition, sixStar: boolean): Html | string {
  const p = x.pull;
  if (x.extra) return 'Not a pull';
  if (x.reward) {
    const tail = `${p?.bannerPull ? ` · ${kind === 'weap' ? `set ${Math.ceil(p.bannerPull / 10)}` : `pull ${p.bannerPull}`}` : ''}${x.estimated ? ' · estimated' : ''}`;
    // A Token carries its mark (a light star in a thin 6★-orange ring); an Arsenal rate-up copy is not a Token.
    return x.reward === 'Token' ? html`<span class="token-word">${TOKEN_GLYPH}Token</span>${tail}` : `${x.reward}${tail}`;
  }
  if (!p || p.bannerPull === null) return 'Free';
  const n = kind === 'weap' ? Math.ceil(p.bannerPull / 10) : p.bannerPull;
  return html`<span class="pull-no num" title="${kind === 'weap' ? 'Set' : 'Pull'} ${n}">${n}</span>${sixStar && p.pity !== null ? ` · ${p.pity}/${pityMax(kind, x.poolId)}` : ''}`;
}

/** A copy's marker: Extra, Reward, Free, or how its 50/50 went ("Lost"). */
function copyTag(x: Acquisition): Html | string {
  const p = x.pull;
  if (x.extra) return badge('Extra', 'outline');
  return x.reward ? badge('Reward', 'outline') : p?.outcome ? OUTCOME[p.outcome] : p?.bannerPull === null ? badge('Free', 'outline') : '';
}

/** One copy as a row of the pull list: date, banner, pull and pity, marker, and the Potential it gave. */
function pullRow(kind: Kind, x: Acquisition, sixStar: boolean): Html {
  const spare = x.copy > MAX_COPIES;
  const cls = `wiki-pull${x.copy === MAX_COPIES ? ' max' : spare ? ' spare' : ''}`;
  const level = html`<span class="wiki-copy" title="Copy ${x.copy}">${spare ? `+${x.copy - MAX_COPIES}` : `P${x.copy - 1}`}</span>`;
  return html`<a class="${cls}" href="${x.extra ? '/settings' : bannerHref(kind, x.poolId)}" ${raw(x.extra ? 'title="Extra copies are listed in Settings"' : '')}>
    <span class="num secondary">${x.extra ? 'Extra' : fmtDate(x.ts)}</span>
    <span class="ellipsis wiki-em">${x.bannerName}</span>
    <span class="num secondary wiki-pull-at">${copyAt(kind, x, sixStar)}</span>
    <span class="wiki-pull-tag">${copyTag(x)}</span>
    ${level}
  </a>`;
}

/**
 * Pull history as a Potential ladder: the Potential reached, then P0–P5,
 * each in a circle (lit once unlocked) beside the copy that unlocked it,
 * unlocked Potentials
 * opening what they do, and the spare copies folded away under it.
 */
function ladderBox(kind: Kind, owned: Owned, info: LadderInfo): Html {
  const level = potentialLevel(owned);
  const sixStar = (info.rarity ?? 6) === 6;
  const byCopy = new Map(owned.acquisitions.map((x) => [x.copy, x]));
  const spares = owned.acquisitions.filter((x) => x.copy > MAX_COPIES).reverse();
  const when = (x: Acquisition) => (x.extra ? 'Extra' : fmtDate(x.ts));
  const copyCells = (x: Acquisition) => html`<span class="ladder-copy">
    <span class="num secondary">${when(x)}</span>
    <span class="ellipsis wiki-em">${x.bannerName}</span>
    <span class="num secondary ladder-at">${copyAt(kind, x, sixStar)}</span>
    <span class="wiki-pull-tag">${copyTag(x)}</span>
  </span>`;
  const rows = Array.from({ length: MAX_POTENTIAL + 1 }, (_, n) => {
    const x = byCopy.get(n + 1);
    const name = n === 0 ? 'Base' : info.names[n - 1] ?? '';
    const detail = n > 0 ? info.details[n - 1] : null;
    if (!x) {
      // Locked: dimmed, but what it does still opens.
      const lockedHead = html`<span class="ladder-mark">P${n}</span><span class="ellipsis ladder-name">${name}</span>`;
      return detail
        ? html`<div class="ladder-row locked">${accordion(`ladder-${kind}-${n}`, lockedHead, detail)}</div>`
        : html`<div class="ladder-row locked solo">${lockedHead}</div>`;
    }
    const headRow = html`<span class="ladder-mark on">P${n}</span>
      <span class="ellipsis ladder-name">${name}</span>
      ${copyCells(x)}`;
    return detail
      ? html`<div class="ladder-row on">${accordion(`ladder-${kind}-${n}`, headRow, detail)}</div>`
      : html`<a class="ladder-row on" href="${x.extra ? '/settings' : bannerHref(kind, x.poolId)}">${headRow}</a>`;
  });
  return html`<div class="card ladder">
    <div class="ladder-head">
      <div class="metric-label"><span>Potential</span>${potentialStar(owned.potential)}</div>
      <div class="ladder-totals">${level}</div>
    </div>
    <div class="ladder-rows">${rows}</div>
    ${spares.length
      ? html`<div class="ladder-spare">${accordion(`ladder-${kind}-spare`, html`<span class="ladder-level">${spares.length} more</span>`, html`<div class="wiki-pulls">${spares.map((x) => pullRow(kind, x, sixStar))}</div>`)}</div>`
      : ''}
    ${info.note ? html`<div class="ladder-note">${info.note}</div>` : ''}
  </div>`;
}

/**
 * What each Potential is, for the ladder: P1–P5's names (operators; empty for
 * weapons, whose Potential is one text) and what each does (opened from its
 * row), plus a note under the ladder (a weapon's Potential text).
 */
export interface LadderInfo {
  /** The item's rarity: pity shows for 6★ only. */
  rarity?: number;
  names: string[];
  details: (Html | null)[];
  note?: Html;
}

/** Potentials: the Potential ladder (`ladderBox`), or what's missing to show it. */
export function ownedSection(kind: Kind, name: string, a: Analysis | null, owned: Owned | undefined, ladder?: LadderInfo, free = false): Html {
  const head = html`<div class="section-head"><h2 class="heading-20">Potentials</h2></div>`;
  // Never on a banner (event gifts: Purrchena, Mimino): pull history can't hold
  // a copy, so point at Settings → Extra copies instead of the import.
  if (free && !owned?.copies) {
    return html`<section class="section">${head}
      <div class="card">${emptyState('redeem', `${name} isn't on any banner.`, {
        action: html`<a class="btn secondary sm" href="/settings">${icon('add')}Extra copies</a>`,
      })}</div>
    </section>`;
  }
  if (!a && !owned?.copies) {
    return html`<section class="section">${head}
      <div class="card">${emptyState('inbox', `Import your pull history to see how many copies of ${name} you have and their Potential.`, {
        action: html`<button class="btn secondary sm" data-action="import">${icon('upload_file')}Import</button>`,
      })}</div>
    </section>`;
  }
  if (!owned || !owned.copies) {
    return html`<section class="section">${head}
      <div class="card">${emptyState('inventory_2', html`No copies of ${name} in your pull history yet. ${owned?.selectors ? `You earned ${owned.selectors} Selector${owned.selectors > 1 ? 's' : ''} on banners featuring ${name}; if you picked ${name}, that copy isn't counted here.` : ''}`)}</div>
    </section>`;
  }

  return html`<section class="section">
    ${head}
    ${ladderBox(kind, owned, ladder ?? { names: [], details: [] })}
    ${owned.selectors
      ? html`<p class="copy-13 secondary wiki-note">You also earned ${owned.selectors} Selector${owned.selectors > 1 ? 's' : ''} on banners featuring ${name}; any picked for ${name} aren't counted.</p>`
      : ''}
  </section>`;
}

/**
 * Potential as the game counts it: P0 for the first copy, one more per
 * duplicate, P5 at max (6 copies).
 */
const potentialLevel = (owned: Owned): string => `P${Math.max(owned.potential, 0)}`;

/** Small Potential/copies tag for index tiles. */
export function ownedTag(owned: Owned | undefined): Html {
  if (!owned?.copies) return raw('');
  return html`<span class="wiki-tile-tag" title="${owned.copies} cop${owned.copies > 1 ? 'ies' : 'y'}">${potentialLevel(owned)}</span>`;
}

/**
 * A section's views as side tabs (a row on phones), like Essences': links,
 * with a count where there is one. `body` is the view itself; `head`, the
 * page's header, sits above the tabs so the view starts at the top.
 */
export function sideTabs(label: string, views: [href: string, name: string, count: string][], current: string, body: Html, head?: Html, aside?: Html): Html {
  const nav = html`<nav class="collection-tabs" aria-label="${label}">
      ${views.map(
        ([href, name, count]) =>
          html`<a class="collection-tab" href="${href}" ${raw(href === current ? 'aria-current="true"' : '')}><span>${name}</span><span class="label-12 secondary num">${count}</span></a>`,
      )}
    </nav>`;
  // `aside`: more in the side column, under the tabs (Rotations → Parser's runs).
  return html`<div class="collection-layout">
    ${head ?? ''}
    ${aside ? html`<div class="collection-side">${nav}${aside}</div>` : nav}
    <div class="min0">${body}</div>
  </div>`;
}

/** Database: every operator and weapon (wiki data, with the player's copies). */
export const databaseTabs = (kind: Kind, head: Html, body: Html): Html =>
  sideTabs('Database', [[infoHref('char'), 'Operators', ''], [infoHref('weap'), 'Arsenals', '']], infoHref(kind), body, head);

/** Pulls: the player's banners of each kind (with how many they pulled on), and Stats. */
export function pullsTabs(current: 'char' | 'weap' | 'stats', head: Html, body: Html): Html {
  const pulled = (kind: Kind) => String(state.analysis?.banners.filter((b) => b.kind === kind && b.paidPulls > 0).length ?? '');
  return sideTabs(
    'Pulls',
    [
      [bannerHref('char'), BANNERS_LABEL.char, pulled('char')],
      [bannerHref('weap'), 'Arsenal Issues', pulled('weap')],
      ['/banner/stats', 'Stats', ''],
    ],
    current === 'stats' ? '/banner/stats' : bannerHref(current),
    body,
    head,
  );
}
