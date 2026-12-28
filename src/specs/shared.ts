/** Small formatters used by more than one spec file. */
import { plural } from '../utils/text';
import type { Cell } from './engine';

/** 34 months as "2 years 10 months". */
export function formatDuration(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? plural(y, 'year') : '', m || !y ? plural(m, 'month') : ''].filter(Boolean).join(' ');
}

/** Calendar dates are handled as midnight UTC, so no time zone can shift them. */
export const DAY = 86400000;
export const utc = (s: string) => new Date(`${s}T00:00:00Z`);
export const plus = (d: Date, days: number) => new Date(d.getTime() + days * DAY);
export const day = (d: Date): Cell => {
  if (d.getUTCFullYear() > 9999 || d.getUTCFullYear() < 1) throw new Error('Enter a date between the years 1 and 9999.');
  return { show: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), copy: d.toISOString().slice(0, 10) };
};
