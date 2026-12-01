import { raw } from './html';

/**
 * The Token's marks: a white star on a disc or drop in `--token-fill` (banners.css), the 6★ orange
 * (`--r6`; only 6★ operators have rate-up banners); the reward stat's star is cut out instead.
 */
const STAR = 'M12 4.1L14.32 9.31L19.99 9.9L15.75 13.72L16.94 19.3L12 16.45L7.06 19.3L8.25 13.72L4.01 9.9L9.68 9.31Z';

/** White star on a `--token-fill` disc: banner card's reward stat, the 6★ strip's Token tiles, the copies list. */
export const TOKEN_GLYPH = raw(
  `<svg class="token-glyph" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="var(--token-fill)"/><path fill="#fff" d="${STAR}"/></svg>`,
);

/** The banner card's reward stat (the "20/240"): a solid disc with the star punched out (evenodd), so the card shows through. No outline or shadow. */
export const TOKEN_STAT = raw(
  `<svg class="token-glyph" viewBox="0 0 24 24" aria-hidden="true"><path class="cut" fill-rule="evenodd" fill="var(--token-fill)" d="M0 12a12 12 0 1 0 24 0a12 12 0 1 0-24 0Z${STAR}"/></svg>`,
);

/** The star alone, for the ruler's Token teardrop, whose own fill is the orange (the star takes its colour: white). */
export const TOKEN_STAR = raw(`<svg class="token-star" viewBox="3 3 18 17.5" aria-hidden="true"><path fill="currentColor" d="${STAR}"/></svg>`);
