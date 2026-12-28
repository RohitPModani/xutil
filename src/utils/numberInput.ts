/**
 * Reading and printing numbers for the calculator pages. Pure, so
 * scripts/check-calculators.mjs can load it.
 */

const DECIMAL = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
/** Mid-entry fragments such as "-", "." and "1e-" are not errors yet. */
const UNFINISHED = /^[-+]?\.?$|^[-+]?(\d+\.?\d*|\.\d+)e[-+]?$/i;

export interface NumberRead {
  /** `null` while the field is empty, unfinished or wrong. */
  n: number | null;
  /** Empty unless the text can never become a number. */
  error: string;
}

/** Whether this page's language writes 1,5 for one and a half. scripts/i18n.mjs sets __LANG__. */
const COMMA = typeof __LANG__ !== 'undefined' && /^(es|fr|ru|de|it|nl|pl)/.test(__LANG__);
/**
 * "1.234,5", "1 234,5" and "1,5" with a decimal point, and "250.000", "1.234.567" and "250 000" without one.
 * ponytail: "1.125" stays one and an eighth, since fields start with values such as "6.125". Write commas into the fields themselves if that misleads people.
 */
const pointed = (s: string) => {
  if (COMMA && /^[-+]?[1-9]\d{0,2}(?:(?:[ \u00a0\u202f]\d{3})+|(?:\.\d{3}){2,}|\.\d\d0)$/.test(s)) return s.replace(/[^\d+-]/g, '');
  const m = COMMA && /^([-+]?)(\d{1,3}(?:[.\u0020\u00a0\u202f]\d{3})+|\d*),(\d*)$/.exec(s);
  return m ? `${m[1]}${m[2].replace(/\D/g, '')}.${m[3]}` : s;
};
/** Decimal commas in a pasted list, "1,5; 2,5" or "1,5 2,5". In "1,2,3" and "1, 2, 3" they separate. */
export const pointedList = (s: string) => (COMMA && !/,\s|\d,\d+,/.test(s) && /[;\s]/.test(s.trim()) ? s.replace(/(\d),(?=\d)/g, '$1.') : s);

export function readNumber(text: string): NumberRead {
  const raw = pointed(text.trim());
  if (!raw || UNFINISHED.test(raw)) return { n: null, error: '' };
  if (!DECIMAL.test(raw)) return { n: null, error: 'Enter a number, for example 12.5.' };
  const n = Number(raw);
  return Number.isFinite(n) ? { n, error: '' } : { n: null, error: 'That number is too large.' };
}

/** Error text for a field that needs a number above zero. Empty while the field is blank or fine. */
export const positiveError = (read: NumberRead, name: string) =>
  read.error || (read.n !== null && read.n <= 0 ? `${name} must be greater than zero.` : '');

/** Drops binary floating-point noise: 0.1 + 0.2 becomes 0.3. Also turns -0 into 0. */
export const tidy = (n: number) => (Number.isFinite(n) ? Number(n.toPrecision(12)) + 0 : n);

const display = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 });
const plain = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 12, useGrouping: false });

/** For reading: grouped digits in the visitor's locale. */
export const formatDisplay = (n: number) =>
  n !== 0 && (Math.abs(n) < 1e-6 || Math.abs(n) >= 1e15) ? n.toExponential(6).replace(/\.?0+e/, 'e') : display.format(n);

/** For copying: no grouping and a dot for the decimal point, so it pastes back into a field. */
export const formatPlain = (n: number) => plain.format(n);
