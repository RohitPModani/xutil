import { DateTime } from 'luxon';
import { area, check, date, fix, num, plainNumber, select, showNumber, text, unit, type Cell, type FieldDef, type Specs } from './engine';
import { day, DAY, plus, utc } from './shared';
import { form, noun, plural } from '../utils/text';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n: number) => String(n).padStart(2, '0');
const moment = (k: string, label: string, value: string, opts: Partial<FieldDef> = {}): FieldDef => ({ k, label, type: 'datetime-local', value, ...opts });
/** A wall-clock value read as if it were UTC. */
const wall = (s: string) => new Date(`${s}Z`);
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const yearStart = (y: number) => utc(`${String(y).padStart(4, '0')}-01-01`);
const dayOfYear = (d: Date) => Math.round((d.getTime() - yearStart(d.getUTCFullYear()).getTime()) / DAY) + 1;
const ymd = (y: number, m: number, d: number) => {
  const x = new Date(0);
  x.setUTCFullYear(y, m - 1, d);
  return x;
};
const isoWeek = (d: Date): [number, number] => {
  const thursday = plus(d, 3 - ((d.getUTCDay() + 6) % 7));
  const y = thursday.getUTCFullYear();
  return [y, Math.floor((dayOfYear(thursday) - 1) / 7) + 1];
};
const yearField = (value: number) => num('y', 'Year', value, { min: 1, max: 9999, int: true });

const hms = (seconds: number) => {
  const a = Math.round(Math.abs(seconds));
  return `${seconds < 0 && a ? '-' : ''}${showNumber(Math.floor(a / 3600))}:${two(Math.floor(a / 60) % 60)}:${two(a % 60)}`;
};
const words = (seconds: number) => {
  const a = Math.round(Math.abs(seconds));
  const p = [plural(Math.floor(a / 86400), 'day'), plural(Math.floor(a / 3600) % 24, 'hour'), plural(Math.floor(a / 60) % 60, 'minute'), plural(a % 60, 'second')].filter((x) => !x.startsWith('0 '));
  return (seconds < 0 && a ? 'minus ' : '') + (p.join(' ') || '0 seconds');
};
/** 1:30, 1:30:15, 2h 15m, 90m, 1.5h, 45 → seconds. A bare number is minutes. */
export function parseTimeSpan(source: string): number {
  const s = source.trim().toLowerCase().replace(/[−–]/g, '-');
  const sign = s.startsWith('-') ? -1 : 1;
  const t = s.replace(/^[+-]\s*/, '');
  const c = /^(\d+):([0-5]?\d)(?::([0-5]?\d(?:\.\d+)?))?$/.exec(t);
  let v = NaN;
  if (c) v = Number(c[1]) * 3600 + Number(c[2]) * 60 + Number(c[3] ?? 0);
  else if (/^\d+(\.\d+)?$/.test(t)) v = Number(t) * 60;
  else if (/^(\d+(\.\d+)?\s*(d|days?|h|hrs?|hours?|m|mins?|minutes?|s|secs?|seconds?)\s*)+$/.test(t)) {
    v = 0;
    for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])[a-z]*/g)) v += Number(m[1]) * { d: 86400, h: 3600, m: 60, s: 1 }[m[2] as 'd']!;
  }
  if (!Number.isFinite(v) || v > 1e12) throw new Error(`“${source.trim().slice(0, 30)}” is not a length of time. Write it like 1:30, 2h 15m or 45m.`);
  return sign * v;
}
/** 9:00, 9.30, 0930, 5pm, 5:30 PM → minutes after midnight. */
export function parseClock(source: string): number {
  const t = /^(\d{1,2})(?:[:.]?([0-5]\d))?(?:[:.][0-5]\d)?\s*(?:([ap])\.?\s*m\.?)?(?:\s*(?:hrs?|hours?|h))?$/i.exec(source.trim());
  let h = t ? Number(t[1]) : NaN;
  const m = Number(t?.[2] ?? 0);
  if (t?.[3]) h = h >= 1 && h <= 12 ? (h % 12) + (t[3].toLowerCase() === 'p' ? 12 : 0) : NaN;
  if (!(h < 24 || (h === 24 && m === 0))) throw new Error(`“${source.trim().slice(0, 20)}” is not a time of day. Write it like 9:00, 17:30 or 5:30 PM.`);
  return h * 60 + m;
}
const clock = (min: number) => `${two(Math.floor(min / 60) % 24)}:${two(min % 60)}`;
const clock12 = (min: number) => `${Math.floor(min / 60) % 12 || 12}:${two(min % 60)} ${Math.floor(min / 60) % 24 < 12 ? 'AM' : 'PM'}`;
const hm = (min: number) => `${Math.floor(min / 60)} h ${two(min % 60)} min`;

const ZONES = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])];
const zone = (k: string, value: string) => select(k, 'Time zone', ZONES, value);

/* ---- Moon, after Meeus, Astronomical Algorithms, chapters 47 to 49 ---- */
const sin = (d: number) => Math.sin((d * Math.PI) / 180);
const cos = (d: number) => Math.cos((d * Math.PI) / 180);
const jd = (d: Date) => d.getTime() / DAY + 2440587.5;
const fromJd = (j: number) => new Date((j - 2440587.5) * DAY);
/** The time of a new (0) or full (0.5) moon, k lunations after January 2000, within a few minutes. */
function moonAt(k: number): Date {
  const T = k / 1236.85;
  const E = 1 - 0.002516 * T;
  const M = 2.5534 + 29.1053567 * k;
  const N = 201.5643 + 385.81693528 * k + 0.0107582 * T * T;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T;
  const O = 124.7746 - 1.56375588 * k;
  const full = Math.abs(k % 1) > 0.25;
  const base = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T;
  const c = full ? [-0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209, -0.00111] : [-0.4072, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208, -0.00111];
  const add = c[0] * sin(N) + c[1] * E * sin(M) + c[2] * sin(2 * N) + c[3] * sin(2 * F) + c[4] * E * sin(N - M) + c[5] * E * sin(N + M) + c[6] * E * E * sin(2 * M) + c[7] * sin(N - 2 * F) - 0.00057 * sin(N + 2 * F) + 0.00056 * E * sin(2 * N + M) - 0.00042 * sin(3 * N) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F) - 0.00024 * E * sin(2 * N - M) - 0.00017 * sin(O);
  // Dynamical time runs ahead of UTC by about 69 seconds in this century.
  return fromJd(base + add - 69 / 86400);
}
/** Angle between Moon and Sun, 0 new, 180 full. */
function elongation(d: Date): number {
  const T = (jd(d) - 2451545) / 36525;
  const D = 297.8501921 + 445267.1114034 * T;
  const M = 357.5291092 + 35999.0502909 * T;
  const N = 134.9633964 + 477198.8675055 * T;
  const F = 93.272095 + 483202.0175233 * T;
  const moon = 6.288774 * sin(N) + 1.274027 * sin(2 * D - N) + 0.658314 * sin(2 * D) + 0.213618 * sin(2 * N) - 0.185116 * sin(M) - 0.114332 * sin(2 * F) + 0.058793 * sin(2 * D - 2 * N) + 0.057066 * sin(2 * D - M - N) + 0.053322 * sin(2 * D + N) + 0.045758 * sin(2 * D - M);
  const sun = 1.914602 * sin(M) + 0.019993 * sin(2 * M);
  return (((D + moon - sun) % 360) + 360) % 360;
}

/** Sunrise equation as published by NOAA. Minutes after midnight UTC, or null when the Sun stays up or down. */
function sunTimes(d: Date, lat: number, lon: number) {
  const calc = (minutes: number) => {
    const T = (jd(d) + minutes / 1440 - 2451545) / 36525;
    const L = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
    const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
    const lambda = L + C - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T);
    const eps = 23.439291 - 0.0130042 * T + 0.00256 * cos(125.04 - 1934.136 * T);
    const decl = (Math.asin(sin(eps) * sin(lambda)) * 180) / Math.PI;
    const y = Math.tan((eps * Math.PI) / 360) ** 2;
    const eq = ((4 * 180) / Math.PI) * (y * sin(2 * L) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L) - 0.5 * y * y * sin(4 * L) - 1.25 * e * e * sin(2 * M));
    return { decl, eq };
  };
  const noon = 720 - 4 * lon - calc(720 - 4 * lon).eq;
  const at = (altitude: number, side: -1 | 1): number | null => {
    let t = noon;
    for (let i = 0; i < 3; i++) {
      const { decl, eq } = calc(t);
      const x = (sin(altitude) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
      if (x > 1 || x < -1) return null;
      t = 720 - 4 * lon - eq + ((side * Math.acos(x) * 180) / Math.PI) * 4;
    }
    return t;
  };
  return { noon, at, up: sin(lat) * sin(calc(noon).decl) > 0 };
}

/** Gregorian Easter Sunday (Meeus, Jones and Butcher). */
function easter(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const x = h + l - 7 * m + 114;
  return ymd(y, Math.floor(x / 31), (x % 31) + 1);
}
/** Orthodox Easter, moved from the Julian to the Gregorian calendar. */
function orthodox(y: number): Date {
  const d = (19 * (y % 19) + 15) % 30;
  const e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7;
  const x = d + e + 114;
  return plus(ymd(y, Math.floor(x / 31), (x % 31) + 1), Math.floor(y / 100) - Math.floor(y / 400) - 2);
}

const ISO = /^([+-])?P(?!$)(?:(\d+(?:[.,]\d+)?)Y)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?!$)(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i;

/** Every epoch as [100 ns steps from 1601 to its start, 100 ns steps in one unit]. */
const EPOCHS: Record<string, [label: string, start: bigint, step: bigint]> = {
  filetime: ['Windows FILETIME, LDAP', 0n, 1n],
  ticks: ['.NET ticks', -504911232000000000n, 1n],
  webkit: ['Chrome and WebKit (µs since 1601)', 0n, 10n],
  unix: ['Unix seconds', 116444736000000000n, 10000000n],
  unixms: ['Unix milliseconds', 116444736000000000n, 10000n],
  cocoa: ['Apple Cocoa (s since 2001)', 126227808000000000n, 10000000n],
  hfs: ['Mac HFS+ (s since 1904)', 95616288000000000n, 10000000n],
  ntp: ['NTP (s since 1900)', 94354848000000000n, 10000000n],
};

const specs: Specs = {
  'week-number-calculator': {
    fields: [date('d', 'Date', '2026-12-28')],
    run: ({ s }) => {
      const d = utc(s.d);
      const [y, w] = isoWeek(d);
      const monday = plus(d, -((d.getUTCDay() + 6) % 7));
      const jan1 = yearStart(d.getUTCFullYear());
      const us = Math.floor((dayOfYear(d) - 1 + jan1.getUTCDay()) / 7) + 1;
      const last = isoWeek(ymd(y, 12, 28))[1];
      const n = dayOfYear(d);
      const len = leap(d.getUTCFullYear()) ? 366 : 365;
      return { rows: [['ISO week', { show: `Week ${w} of ${y}`, copy: String(w) }], ['Written', `${y}-W${two(w)}-${((d.getUTCDay() + 6) % 7) + 1}`], ['Week starts', day(monday)], ['Week ends', day(plus(monday, 6))], ['US week number', us], ['Day of the year', { show: `${n} of ${len}`, copy: String(n) }], ['Days left in the year', len - n], [`Weeks in ${y}`, last]] };
    },
    about: {
      seo: 'Week Number Calculator (ISO and US)',
      intro: 'A week number calculator that gives the ISO week, the US week, the first and last day of that week, and the day of the year for any date.',
      notes: ['ISO weeks start on Monday, and week 1 is the one with the first Thursday of the year.', 'So the first days of January can belong to the last week of the year before, and the last days of December to week 1 of the next.', 'In the US system weeks start on Sunday and week 1 contains 1 January.'],
      example: '28 December 2026\nISO week 53 of 2026',
      faq: [['Which years have 53 weeks?', 'Those that start on a Thursday, and leap years that start on a Wednesday, such as 2020, 2026 and 2032.'], ['How do I get the ISO week in Excel?', 'With `=ISOWEEKNUM(A1)`. Plain `WEEKNUM` uses the US system.'], ['Why does my calendar show another number?', 'It is probably set to weeks that start on Sunday. The table shows both.']],
    },
  },
  'day-of-week-calculator': {
    fields: [date('d', 'Date', '1969-07-20')],
    run: ({ s }) => {
      const d = utc(s.d);
      const w = d.getUTCDay();
      const nth = Math.ceil(d.getUTCDate() / 7);
      const [m, dd, y] = [d.getUTCMonth(), d.getUTCDate(), d.getUTCFullYear()];
      const ord = ['', 'first', 'second', 'third', 'fourth', 'fifth'][nth];
      const rows = Array.from({ length: 8 }, (_, i) => y + i + 1).filter((x) => x <= 9999 && (m !== 1 || dd !== 29 || leap(x))).map((x) => [x, WEEKDAYS[ymd(x, m + 1, dd).getUTCDay()]]);
      return { rows: [['Day', WEEKDAYS[w]], ['In the month', `The ${ord} ${WEEKDAYS[w]} of ${MONTHS[m]} ${y}`], ['Day of the year', dayOfYear(d)], ['Weekend', w === 0 || w === 6 ? 'Yes' : 'No']], table: rows.length ? { caption: 'The same date in later years', head: ['Year', 'Day'], rows: rows.map(([a, b]) => [String(a), b]) } : undefined };
    },
    about: {
      seo: 'Day of the Week Calculator for Any Date',
      intro: 'A day of the week calculator that tells you which weekday any date falls on, past or future, and what day it will be in the years after.',
      notes: ['Works from the year 1 to 9999 in the Gregorian calendar.', 'Countries changed from the Julian calendar between 1582 and 1923, so older dates in history books may be off by 10 to 13 days.', 'A date moves on by one weekday each year, and by two after a leap day.'],
      example: '20 July 1969\nSunday',
      faq: [['What day was I born on?', 'Enter your birthday to see. Seven answers are possible, all about equally common, though fewer babies arrive at weekends today.'], ['When does the same date fall on the same day again?', 'After 5, 6 or 11 years, depending on the leap years between.'], ['Is there a way to do it in my head?', 'Yes, John Conway’s Doomsday rule: 4/4, 6/6, 8/8, 10/10 and 12/12 share one weekday in every year.']],
    },
  },
  'leap-year-calculator': {
    fields: [num('y', 'Year', 2028, { min: 1, max: 9999, int: true })],
    run: ({ n }) => {
      const y = n.y;
      const why = y % 4 ? `${y} is not divisible by 4` : y % 100 ? `${y} is divisible by 4 and not by 100` : y % 400 ? `${y} is divisible by 100 but not by 400` : `${y} is divisible by 400`;
      let [next, prev] = [y + 1, y - 1];
      while (!leap(next)) next++;
      while (prev > 0 && !leap(prev)) prev--;
      const list: number[] = [];
      for (let x = y; list.length < 10 && x <= 9999; x++) if (leap(x)) list.push(x);
      return { rows: [['Leap year', leap(y) ? 'Yes' : 'No'], ['Because', why], ['Days in the year', leap(y) ? 366 : 365], ['Next leap year', plainNumber(next)], ['Leap year before', prev > 0 ? plainNumber(prev) : 'None'], ['Starts on a', WEEKDAYS[ymd(y, 1, 1).getUTCDay()]]], table: list.length ? { caption: 'Coming leap years', head: ['Year', '29 February is a'], rows: list.map((x) => [String(x), WEEKDAYS[ymd(x, 2, 29).getUTCDay()]]) } : undefined };
    },
    about: {
      seo: 'Leap Year Calculator and List',
      intro: 'A leap year calculator that says whether a year has 366 days, explains why, and lists the next leap years with the weekday of 29 February.',
      notes: ['A year is a leap year if it can be divided by 4, except for full centuries, which must be divisible by 400.', 'So 2000 was one, while 1900 was not and 2100 will not be.', 'The rule is applied to all years, although the Gregorian calendar only began in 1582.'],
      example: '2028\nYes, 366 days',
      faq: [['Why do we need leap years?', 'The Earth takes 365.2422 days to go round the Sun. Without the extra day the seasons would drift by almost a month a century.'], ['When do people born on 29 February have their birthday?', 'Legally on 28 February in some countries and on 1 March in others. Everyone may celebrate when they like.'], ['How do I test for a leap year in code?', '`(y % 4 == 0 && y % 100 != 0) || y % 400 == 0`']],
    },
  },
  'iso-8601-duration-converter': {
    fields: [select('m', 'Convert', [['p', 'ISO 8601 to words and seconds'], ['b', 'Time to ISO 8601']]), text('p', 'Duration', 'P1DT2H30M', { when: (r) => r.m === 'p' }), text('t', 'Length of time', '1d 2h 30m', { hint: 'Such as 1:30:00, 2h 15m or 90m.', when: (r) => r.m === 'b' })],
    run: ({ s }) => {
      let sec: number;
      let vague = false;
      let parts = '';
      if (s.m === 'p') {
        const t = ISO.exec(s.p.trim());
        if (!t) throw new Error('That is not an ISO 8601 duration. It looks like P1DT2H30M: P, then days, T, then hours, minutes and seconds.');
        const v = t.slice(2).map((x) => (x ? Number(x.replace(',', '.')) : 0));
        vague = Boolean(v[0] || v[1]);
        const U: [string, number][] = [[noun('year'), 31556952], [noun('month'), 2629746], [noun('week'), 604800], [noun('day'), 86400], [noun('hour'), 3600], [noun('minute'), 60], [noun('second'), 1]];
        sec = v.reduce((a, x, i) => a + x * U[i][1], 0) * (t[1] === '-' ? -1 : 1);
        parts = v.map((x, i) => (x ? `${plainNumber(x)} ${form(x, U[i][0])}` : '')).filter(Boolean).join(', ') || '0 seconds';
        if (t[1] === '-') parts = `minus ${parts}`;
      } else {
        sec = parseTimeSpan(s.t);
        parts = words(sec);
      }
      if (Math.abs(sec) > 1e15) throw new Error('That duration is too long.');
      const a = Math.abs(sec);
      const [d, h, m] = [Math.floor(a / 86400), Math.floor(a / 3600) % 24, Math.floor(a / 60) % 60];
      const rest = fix(a % 60, 3);
      const time = `${h ? `${h}H` : ''}${m ? `${m}M` : ''}${rest ? `${plainNumber(rest)}S` : ''}`;
      const norm = `${sec < 0 ? '-' : ''}P${d ? `${plainNumber(d)}D` : ''}${time ? `T${time}` : d ? '' : 'T0S'}`;
      return { rows: [['In words', parts], ['Seconds', fix(sec, 3)], ['Minutes', fix(sec / 60, 4)], ['Hours', fix(sec / 3600, 4)], ['Days', fix(sec / 86400, 5)], ['As h:mm:ss', hms(sec)], ['ISO 8601, normalised', norm]], note: vague ? 'Years and months have no fixed length. The totals use the average year of 365.2425 days and a twelfth of it for a month.' : undefined };
    },
    about: {
      seo: 'ISO 8601 Duration Converter: PT1H30M to Seconds',
      intro: 'An ISO 8601 duration converter that explains strings such as P1DT2H30M in words, turns them into seconds, minutes and hours, and writes new ones.',
      notes: ['`P` starts every duration and `T` separates days from hours, so `P1M` is a month and `PT1M` a minute.', 'Weeks are written `P2W`. Decimals are allowed, such as `PT0.5S`.', 'YouTube, schema.org recipes, Java `Duration` and many APIs use this format.'],
      example: 'P1DT2H30M\n1 day, 2 hours, 30 minutes\n95,400 seconds',
      faq: [['What does PT15M mean?', '15 minutes.'], ['How do I write 90 minutes?', '`PT90M` and `PT1H30M` are both valid.'], ['Can a duration be negative?', 'The 2019 edition allows a leading minus as an extension, and Java and others accept it.']],
    },
  },
  'time-duration-calculator': {
    fields: [text('a', 'From', '9:00', { hint: '24-hour or with AM and PM.' }), text('b', 'To', '17:30'), num('p', 'Break (minutes)', 30, { min: 0, max: 1440 }), num('r', 'Pay per hour', '', { optional: true, min: 0 })],
    run: ({ n, s }) => {
      const [a, b] = [parseClock(s.a), parseClock(s.b)];
      const night = b <= a;
      const gross = b - a + (night ? 1440 : 0);
      const net = gross - n.p;
      if (net < 0) throw new Error('The break is longer than the time between.');
      const pay = (net / 60) * n.r;
      return { rows: [['Duration', hm(gross)], ['Without the break', { show: hm(Math.round(net)), copy: clock(Math.round(net)) }], ['Decimal hours', fix(net / 60, 4)], ['Minutes', fix(net, 2)], ['Seconds', fix(net * 60, 0)], ...(Number.isNaN(n.r) ? [] : ([['Pay', unit(fix(pay, 2), '', 2)]] as [string, Cell][]))], note: night ? 'The end is not after the start, so it is taken as the next day.' : undefined };
    },
    about: {
      seo: 'Time Duration Calculator: Hours Between Times',
      intro: 'A time duration calculator that gives the hours and minutes between two times, less a break, in clock and decimal form, including night shifts.',
      notes: ['An end before the start means the next day, so 22:00 to 6:00 is 8 hours.', 'Decimal hours are what payroll programs want: 7 h 45 min is 7.75.', 'Times can be typed as 17:30, 1730 or 5:30 PM.'],
      example: '9:00 to 17:30, 30 minute break\n8 h 00 min',
      faq: [['How do I turn minutes into decimal hours?', 'Divide by 60. 45 minutes is 0.75 hours.'], ['Can I add up a whole week?', 'Yes, with the timesheet calculator.'], ['Does it know about clock changes?', 'No. On the night the clocks change, add or subtract an hour.']],
    },
  },
  'timesheet-calculator': {
    fields: [area('l', 'Shifts, one per line', 'Mon 9:00-17:30 30\nTue 8:45-17:00 45\nWed 22:00-06:00 30\nThu 9am-1pm', { rows: 7, hint: 'A name, from-to, then the break in minutes.' }), num('r', 'Pay per hour', '', { optional: true, min: 0 }), num('o', 'Overtime after (hours in total)', 40, { min: 0, max: 1000, optional: true }), num('k', 'Overtime rate', 1.5, { min: 1, max: 10, when: (r) => Boolean(r.o.trim()) })],
    run: ({ n, s }) => {
      const list = s.l.split('\n').map((l) => l.trim()).filter(Boolean);
      if (list.length > 1000) throw new Error('Enter at most 1,000 shifts.');
      const T = String.raw`\d{1,2}(?:[:.]?\d{2})?\s*(?:[ap]\.?m\.?)?`;
      const re = new RegExp(`^(.*?)\\s*\\b(${T})\\s*(?:-|–|—|to)\\s*(${T})(?:[\\s,;]+(\\d+)\\s*(?:m|min|minutes)?)?$`, 'i');
      const rows = list.map((l, i) => {
        const t = re.exec(l);
        if (!t) throw new Error(`Line ${i + 1}: write a shift such as “Mon 9:00-17:30 30”.`);
        const [a, b, p] = [parseClock(t[2]), parseClock(t[3]), Number(t[4] ?? 0)];
        const w = b - a + (b <= a ? 1440 : 0) - p;
        if (w < 0) throw new Error(`Line ${i + 1}: the break is longer than the shift.`);
        return { name: t[1].replace(/[:,;]$/, '') || `Shift ${i + 1}`, a, b, p, w };
      });
      const sum = rows.reduce((x, r) => x + r.w, 0);
      const over = Number.isNaN(n.o) ? 0 : Math.max(0, sum - n.o * 60);
      const pay = (((sum - over) + over * (Number.isNaN(n.k) ? 1 : n.k)) / 60) * n.r;
      return { rows: [['Total', { show: hm(sum), copy: `${Math.floor(sum / 60)}:${two(sum % 60)}` }], ['Decimal hours', fix(sum / 60, 4)], ['Average per shift', hm(Math.round(sum / rows.length))], ...(over ? ([['Overtime', hm(Math.round(over))]] as [string, Cell][]) : []), ...(Number.isNaN(n.r) ? [] : ([['Pay before tax', unit(fix(pay, 2), '', 2)]] as [string, Cell][]))], table: { caption: 'Shifts', head: ['Shift', 'From', 'To', 'Break', 'Hours', 'Decimal'], rows: rows.map((r) => [r.name, clock(r.a), clock(r.b), `${r.p} min`, hm(r.w), fix(r.w / 60, 2)]) } };
    },
    about: {
      seo: 'Timesheet Calculator with Breaks and Overtime',
      intro: 'A timesheet calculator that adds up shifts with breaks and night work, gives total and decimal hours, and works out overtime and pay.',
      how: ['Write one shift per line: a name, from-to, and the break in minutes, such as `Mon 9:00-17:30 30`.', 'Add your hourly pay and the hours after which overtime starts, if you need them.', 'Copy the table into a spreadsheet or download it as CSV.'],
      notes: ['A shift that ends before it starts runs over midnight.', 'Overtime counts from the total of all lines, so enter one week at a time.', 'Nothing is saved. Keep your list in a file and paste it again next time.'],
      example: 'Mon 9:00-17:30 30\nTue 8:45-17:00 45\n15 h 30 min',
      faq: [['How do I write 12-hour times?', 'As `9am-5pm` or `9:15 AM-5:30 PM`.'], ['Why does my employer count differently?', 'Many round to 5, 6 or 15 minutes. This page counts every minute.'], ['Is my timesheet uploaded?', 'No. Everything is worked out in your browser.']],
    },
  },
  'time-calculator': {
    fields: [area('l', 'Times to add up, one per line', '1:30\n2h 15m\n45m\n-0:20', { rows: 7, hint: 'A minus in front subtracts. A bare number is minutes.' }), num('x', 'Multiply the total by', 1, { min: 0, max: 100000 })],
    run: ({ n, s }) => {
      const list = s.l.split('\n').map((l) => l.trim()).filter(Boolean);
      if (list.length > 5000) throw new Error('Enter at most 5,000 times.');
      const v = list.map((l, i) => {
        try {
          return parseTimeSpan(l);
        } catch (e) {
          throw new Error(`Line ${i + 1}: ${(e as Error).message}`);
        }
      });
      const t = v.reduce((a, b) => a + b, 0) * n.x;
      if (Math.abs(t) > 1e15) throw new Error('The total is too large.');
      return { rows: [['Total', hms(t)], ['In words', words(t)], ['Hours', fix(t / 3600, 4)], ['Minutes', fix(t / 60, 3)], ['Seconds', fix(t, 3)], ['Average', hms(t / v.length)], ['Entries', v.length]] };
    },
    about: {
      seo: 'Time Calculator: Add and Subtract Time',
      intro: 'A time calculator that adds and subtracts any number of hours, minutes and seconds, such as 1:30 and 2h 15m, and shows total and average.',
      notes: ['1:30 means one hour and thirty minutes. Write 0:01:30 or 90s for a minute and a half.', 'Mix the formats freely: 1:30, 2h 15m, 45m, 90s and 1.5h all work.', 'Multiply helps with repeats, such as ten episodes of 42 minutes.'],
      example: '1:30 + 2h 15m + 45m − 0:20\n4:10:00',
      faq: [['How do I add times in a spreadsheet?', 'Use the format `[h]:mm`, or totals above 24 hours start again from zero.'], ['How do I subtract one time from another?', 'Put a minus in front of the second one.'], ['Can I add song lengths?', 'Yes. Write minutes and seconds as `0:03:45` or `3m 45s`.']],
    },
  },
  'decimal-time-converter': {
    fields: [select('m', 'Convert', [['h', 'Time to decimal hours'], ['d', 'Decimal hours to time']]), text('t', 'Time', '7:45', { hint: 'Such as 7:45, 7:45:30 or 7h 45m.', when: (r) => r.m === 'h' }), num('d', 'Hours', 7.75, { min: 0, max: 1e9, when: (r) => r.m === 'd' })],
    run: ({ n, s }) => {
      const sec = s.m === 'h' ? parseTimeSpan(s.t) : n.d * 3600;
      return { rows: [['Decimal hours', fix(sec / 3600, 4)], ['Hours and minutes', hms(sec)], ['Minutes', fix(sec / 60, 2)], ['Days', fix(sec / 86400, 5)], ['In words', words(sec)]], table: { caption: 'Minutes as decimals', head: ['Minutes', 'Hours'], rows: Array.from({ length: 12 }, (_, i) => (i + 1) * 5).map((m) => [m, (m / 60).toFixed(2)]) } };
    },
    about: {
      seo: 'Time to Decimal Converter: Hours and Minutes',
      intro: 'A time to decimal converter for payroll and invoices that turns 7:45 into 7.75 hours and back, with a table of minutes as decimals.',
      notes: ['Divide the minutes by 60 and add the hours. 7:45 is 7 + 45 ÷ 60 = 7.75.', 'To go back, multiply the part after the point by 60.', '7.30 hours is not 7:30. It is 7 hours and 18 minutes.'],
      example: '7:45\n7.75 hours',
      faq: [['What is 20 minutes as a decimal?', '0.33 hours, rounded.'], ['How many decimals should I use on an invoice?', 'Two are usual. One hundredth of an hour is 36 seconds.'], ['How do I do this in Excel?', 'Multiply the cell by 24 and format it as a number.']],
    },
  },
  'julian-date-converter': {
    fields: [select('m', 'Convert', [['d', 'Date to Julian date'], ['j', 'Julian date to calendar']]), moment('t', 'Date and time (UTC)', '2000-01-01T12:00', { when: (r) => r.m === 'd' }), num('j', 'Julian date', 2451545, { min: 1721425.5, max: 5373484, when: (r) => r.m === 'j' })],
    run: ({ n, s }) => {
      const j = s.m === 'd' ? jd(wall(s.t)) : n.j;
      const d = new Date(Math.round(fromJd(j).getTime() / 1000) * 1000);
      return { rows: [['Julian date (JD)', { show: showNumber(fix(j, 6)), copy: String(fix(j, 6)) }], ['Modified Julian date (MJD)', { show: showNumber(fix(j - 2400000.5, 6)), copy: String(fix(j - 2400000.5, 6)) }], ['Julian day number', plainNumber(Math.floor(j + 0.5))], ['UTC', { show: `${d.toISOString().slice(0, 19).replace('T', ' ')} UTC`, copy: `${d.toISOString().slice(0, 19)}Z` }], ['Weekday', WEEKDAYS[d.getUTCDay()]], ['Ordinal date (YYDDD)', `${two(d.getUTCFullYear() % 100)}${String(dayOfYear(d)).padStart(3, '0')}`], ['Unix time', plainNumber(d.getTime() / 1000)]] };
    },
    about: {
      seo: 'Julian Date Converter (JD, MJD, Ordinal)',
      intro: 'A Julian date converter between calendar dates and the Julian day used in astronomy, with modified Julian date, ordinal date and Unix time.',
      notes: ['The Julian date counts days from noon on 1 January 4713 BC. 2,451,545.0 is noon on 1 January 2000.', 'The modified Julian date starts at midnight: MJD = JD − 2,400,000.5.', 'In food packaging and the military “Julian date” means the year and the day of the year, shown here as the ordinal date.'],
      example: '1 January 2000, 12:00 UTC\nJD 2451545, MJD 51544.5',
      faq: [['Why does the Julian day start at noon?', 'So that one night of observing falls on a single date.'], ['Is it the same as the Julian calendar?', 'No. That is the calendar of Julius Caesar, now 13 days behind ours.'], ['How do I read a Julian date on a tin?', 'The last three digits are the day of the year and those before it the year. 26362 is 28 December 2026.']],
    },
  },
  'date-format-converter': {
    fields: [moment('t', 'Date and time', '2026-03-09T14:05'), zone('z', 'Europe/London'), text('p', 'Your own pattern', 'EEEE, d MMMM yyyy, h:mm a', { optional: true, hint: 'yyyy year, MM month, dd day, HH or h hour, mm minute, a AM/PM.' })],
    run: ({ s }) => {
      const d = DateTime.fromISO(s.t, { zone: s.z });
      if (!d.isValid) throw new Error('Enter a valid date and time.');
      if (s.p.length > 200) throw new Error('Keep the pattern under 200 characters.');
      const f = (p: string, locale = 'en-GB') => d.setLocale(locale).toFormat(p);
      const rows: [string, Cell][] = [['ISO 8601', d.toISO({ suppressMilliseconds: true })!], ['ISO 8601 in UTC', d.toUTC().toISO({ suppressMilliseconds: true })!], ['RFC 2822 (email)', d.toRFC2822()!], ['HTTP header', d.toHTTP()!], ['SQL', f('yyyy-MM-dd HH:mm:ss')], ['Unix time', plainNumber(d.toSeconds())], ['US', f('MM/dd/yyyy h:mm a', 'en-US')], ['UK and India', f('dd/MM/yyyy HH:mm')], ['Germany', f('dd.MM.yyyy HH:mm')], ['Long, US', f('MMMM d, yyyy', 'en-US')], ['Long, UK', f('d MMMM yyyy')], ['For file names', f("yyyy-MM-dd'T'HHmmss")]];
      if (s.p.trim()) rows.unshift(['Your pattern', f(s.p, 'en-US') || ' ']);
      return { rows, table: { caption: 'Pattern letters', head: ['Meaning', 'This date', 'Java, Unicode, date-fns', 'Moment, Day.js', 'Python, C'], rows: [['Year', f('yyyy'), 'yyyy', 'YYYY', '%Y'], ['Month, two digits', f('MM'), 'MM', 'MM', '%m'], ['Month name', f('MMMM'), 'MMMM', 'MMMM', '%B'], ['Month, short', f('MMM', 'en-US'), 'MMM', 'MMM', '%b'], ['Day, two digits', f('dd'), 'dd', 'DD', '%d'], ['Weekday', f('EEEE'), 'EEEE', 'dddd', '%A'], ['Hour, 24', f('HH'), 'HH', 'HH', '%H'], ['Hour, 12', f('hh'), 'hh', 'hh', '%I'], ['Minute', f('mm'), 'mm', 'mm', '%M'], ['Second', f('ss'), 'ss', 'ss', '%S'], ['AM or PM', f('a', 'en-US'), 'a', 'A', '%p'], ['Offset', f('ZZ'), 'xxx', 'Z', '%z']] } };
    },
    about: {
      seo: 'Date Format Converter: ISO, RFC, US, UK',
      intro: 'A date format converter that writes one date in ISO 8601, RFC 2822, SQL, US, UK and German style, or in your own pattern, with a letter table.',
      notes: ['The pattern uses the letters of Java, Unicode and Luxon. Put plain words in single quotes: \'week\' W.', 'The table shows the matching letters for Moment and Day.js and for Python, C and PHP’s strftime.', '03/09/2026 is 9 March in the US and 3 September in the UK. ISO 8601 avoids the doubt.'],
      example: '2026-03-09 14:05, London\nMon, 09 Mar 2026 14:05:00 +0000',
      faq: [['Which format should an API use?', 'ISO 8601 with an offset or a Z, such as `2026-03-09T14:05:00Z`. Every language can read it.'], ['What is the difference between MM and mm?', 'Capital MM is the month and small mm the minutes, in nearly every library.'], ['Why does YYYY give the wrong year at New Year in Java?', 'There YYYY is the week-based year. Use yyyy for the calendar year.']],
    },
  },
  'moon-phase-calculator': {
    fields: [moment('t', 'Date and time (UTC)', '2026-08-12T17:00')],
    run: ({ s }) => {
      const d = wall(s.t);
      const y = d.getUTCFullYear();
      if (y < 1900 || y > 2100) throw new Error('Enter a date between 1900 and 2100.');
      const e = elongation(d);
      const lit = ((1 - cos(e)) / 2) * 100;
      const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
      const near = e < 7 || e > 353 ? 0 : Math.abs(e - 90) < 7 ? 2 : Math.abs(e - 180) < 7 ? 4 : Math.abs(e - 270) < 7 ? 6 : 1 + 2 * Math.floor(e / 90);
      const k0 = Math.floor((jd(d) - 2451550.09766) / 29.530588861) - 1;
      const after = (half: number) => {
        let k = k0 + half;
        while (moonAt(k) <= d) k++;
        return k;
      };
      const [a, b] = [after(0), after(0.5)];
      const show = (x: Date): Cell => {
        const r = new Date(Math.round(x.getTime() / 60000) * 60000).toISOString();
        return { show: `${(day(x) as { show: string }).show}, ${r.slice(11, 16)} UTC`, copy: `${r.slice(0, 16)}Z` };
      };
      const [R, q] = [80, cos(e)];
      const right = e < 180;
      // The lit part: half a disc on one side, closed by half an ellipse.
      const path = `M100 20 A${R} ${R} 0 0 ${right ? 1 : 0} 100 180 A${fix(Math.abs(q) * R, 2)} ${R} 0 0 ${(q > 0) === right ? 0 : 1} 100 20Z`;
      return { rows: [['Phase', names[near]], ['Lit', unit(lit, '%', 1)], ['Age, about', unit((e / 360) * 29.530588861, 'days', 1)], ['Next new moon', show(moonAt(a))], ['Next full moon', show(moonAt(b))]], svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><circle cx="100" cy="100" r="82" fill="#1f2430" stroke="#8a90a0"/><path d="${path}" fill="#f4f0dc"/></svg>`, table: { caption: 'New and full moons ahead', head: ['Phase', 'Time'], rows: Array.from({ length: 12 }, (_, i) => Math.min(a, b) + i / 2).map((k) => [Math.abs(k % 1) > 0.25 ? 'Full moon' : 'New moon', show(moonAt(k))]) } };
    },
    about: {
      seo: 'Moon Phase Calculator with Full Moon Dates',
      intro: 'A moon phase calculator that shows how the Moon looks on any date, how much is lit, and the times of the next new and full moons.',
      notes: ['Times are in UTC and accurate to a few minutes. They follow Jean Meeus’s Astronomical Algorithms.', 'The picture shows the Moon as seen from the northern hemisphere. South of the equator it is mirrored.', 'Works for dates from 1900 to 2100.'],
      example: '12 August 2026\nNew moon at 17:37 UTC, with a total solar eclipse',
      faq: [['How long is a lunar month?', '29.53 days from one new moon to the next.'], ['Is there an eclipse at every new moon?', 'No. The orbit of the Moon is tilted by 5°, so it usually passes above or below the Sun.'], ['What is a blue moon?', 'The second full moon in a calendar month. It happens about every two and a half years.']],
    },
  },
  'sunrise-sunset-calculator': {
    fields: [num('lat', 'Latitude', 48.8566, { min: -90, max: 90 }), num('lon', 'Longitude', 2.3522, { min: -180, max: 180, hint: 'West is negative.' }), date('d', 'Date', '2026-06-21'), zone('z', 'Europe/Paris')],
    run: ({ n, s }) => {
      const base = utc(s.d);
      if (base.getUTCFullYear() < 1900 || base.getUTCFullYear() > 2100) throw new Error('Enter a date between 1900 and 2100.');
      const sun = sunTimes(base, Math.max(-89.99, Math.min(89.99, n.lat)), n.lon);
      const local = (min: number | null): string => (min === null ? 'Does not happen' : DateTime.fromMillis(base.getTime() + Math.round(min) * 60000, { zone: s.z }).toFormat('HH:mm'));
      const [rise, set] = [sun.at(-0.833, -1), sun.at(-0.833, 1)];
      const long = rise === null || set === null ? (sun.up ? 1440 : 0) : Math.round(set - rise);
      return { rows: [['Sunrise', local(rise)], ['Sunset', local(set)], ['Day length', hm(long)], ['Solar noon', local(sun.noon)], ['Civil dawn', local(sun.at(-6, -1))], ['Civil dusk', local(sun.at(-6, 1))], ['Nautical dawn', local(sun.at(-12, -1))], ['Nautical dusk', local(sun.at(-12, 1))], ['Astronomical dawn', local(sun.at(-18, -1))], ['Astronomical dusk', local(sun.at(-18, 1))], ['Golden hour ends, morning', local(sun.at(6, -1))], ['Golden hour starts, evening', local(sun.at(6, 1))]], note: rise === null ? (sun.up ? 'The Sun does not set on this day.' : 'The Sun does not rise on this day.') : undefined };
    },
    about: {
      seo: 'Sunrise and Sunset Calculator by Coordinates',
      intro: 'A sunrise and sunset calculator for any place and date that also gives day length, solar noon, golden hour and all three kinds of twilight.',
      notes: ['Uses the equations of the US weather service NOAA. Between 60° north and south they are accurate to about a minute.', 'Sunrise is when the upper edge of the Sun appears at a flat horizon. Hills and buildings delay it.', 'Your position is not looked up or sent anywhere. Type it, or copy it from a map.'],
      example: 'Paris, 21 June 2026\nSunrise 05:47, sunset 21:58',
      faq: [['What is civil twilight?', 'The time while the Sun is less than 6° below the horizon. It is still light enough to work outside.'], ['When is golden hour?', 'Roughly while the Sun is lower than 6°, just after sunrise and before sunset. Photographers like its soft, warm light.'], ['Why is the earliest sunset not on the shortest day?', 'Because solar noon shifts through the year. In the north the earliest sunset comes in early December.']],
    },
  },
  'easter-date-calculator': {
    fields: [num('y', 'Year', 2027, { min: 1583, max: 4099, int: true })],
    run: ({ n }) => {
      const e = easter(n.y);
      const at = (l: string, k: number): [string, Cell] => [l, day(plus(e, k))];
      return { rows: [['Easter Sunday', day(e)], ['Orthodox Easter', day(orthodox(n.y))], at('Shrove Tuesday', -47), at('Ash Wednesday', -46), at('Palm Sunday', -7), at('Good Friday', -2), at('Easter Monday', 1), at('Ascension Day', 39), at('Pentecost', 49), at('Whit Monday', 50), at('Corpus Christi', 60)], table: { caption: 'The next years', head: ['Year', 'Easter', 'Orthodox Easter'], rows: Array.from({ length: 10 }, (_, i) => n.y + i).map((y) => [String(y), day(easter(y)), day(orthodox(y))]) } };
    },
    about: {
      seo: 'Easter Date Calculator: Western and Orthodox',
      intro: 'An Easter date calculator for any year from 1583 that gives Western and Orthodox Easter and the feasts that depend on it, from Lent to Pentecost.',
      notes: ['Easter is the first Sunday after the first full moon on or after 21 March, by the tables of the church rather than the real sky.', 'It falls between 22 March and 25 April in the West.', 'Orthodox churches use the older Julian calendar, so their Easter is often one to five weeks later.'],
      example: '2027\nEaster Sunday 28 March, Orthodox 2 May',
      faq: [['Why does Easter move?', 'It follows the Moon as well as the Sun, like the Jewish Passover from which it comes.'], ['Which holidays depend on Easter?', 'Carnival, Good Friday, Ascension, Pentecost and Corpus Christi. The list shows them all.'], ['When do both Easters fall on the same day?', 'Now and then: in 2017, 2025, 2028 and 2031, for example.']],
    },
  },
  'calendar-generator': {
    fields: [yearField(2027), select('m', 'Month', [['0', 'Whole year'], ...MONTHS.map((m, i): [string, string] => [String(i + 1), m])], '1'), select('w', 'Week starts on', [['1', 'Monday'], ['0', 'Sunday'], ['6', 'Saturday']]), select('f', 'Format', [['t', 'Plain text'], ['m', 'Markdown table'], ['c', 'CSV']]), check('k', 'Show ISO week numbers', false)],
    run: ({ n, s, b }) => {
      const first = Number(s.w);
      const make = (m: number) => {
        const names = Array.from({ length: 7 }, (_, i) => WEEKDAYS[(first + i) % 7].slice(0, 2));
        const start = ymd(n.y, m, 1);
        const lead = (start.getUTCDay() - first + 7) % 7;
        const count = new Date(ymd(n.y, m + 1, 1).getTime() - DAY).getUTCDate();
        const cells = [...Array<string>(lead).fill(''), ...Array.from({ length: count }, (_, i) => String(i + 1))];
        while (cells.length % 7) cells.push('');
        const weeks = Array.from({ length: cells.length / 7 }, (_, i) => {
          const row = cells.slice(i * 7, i * 7 + 7);
          // The Thursday of the row decides its ISO week.
          const thursday = plus(start, i * 7 - lead + ((4 - first + 7) % 7));
          return b.k ? [String(isoWeek(thursday)[1]), ...row] : row;
        });
        const head = b.k ? ['Wk', ...names] : names;
        const title = `${MONTHS[m - 1]} ${n.y}`;
        if (s.f === 'm') return [`### ${title}`, '', `| ${head.join(' | ')} |`, `|${head.map(() => ' ---: |').join('')}`, ...weeks.map((r) => `| ${r.join(' | ')} |`)].join('\n');
        if (s.f === 'c') return [title, head.join(','), ...weeks.map((r) => r.join(','))].join('\n');
        const line = (r: string[]) => r.map((c) => c.padStart(2)).join(' ').trimEnd();
        const width = head.length * 3 - 1;
        return [title.padStart(Math.floor((width + title.length) / 2)), line(head), ...weeks.map(line)].join('\n');
      };
      const m = Number(s.m);
      return { text: (m ? [m] : MONTHS.map((_, i) => i + 1)).map(make).join('\n\n'), textLabel: 'Calendar', file: `calendar-${n.y}.${s.f === 'm' ? 'md' : s.f === 'c' ? 'csv' : 'txt'}` };
    },
    about: {
      seo: 'Calendar Generator: Text, Markdown and CSV',
      intro: 'A calendar generator that makes a month or a whole year as plain text, a Markdown table or CSV, with week numbers and any first day of the week.',
      notes: ['Paste the text version into notes and code comments with a fixed-width font.', 'The Markdown table works on GitHub, in Notion and in most wikis.', 'Open the CSV in a spreadsheet to build a planner of your own.'],
      example: '    January 2027\nMo Tu We Th Fr Sa Su\n             1  2  3\n 4  5  6  7  8  9 10',
      faq: [['How do I print it?', 'Copy it into a document with a monospaced font, or open the CSV in a spreadsheet and add borders.'], ['Are holidays included?', 'No, since they differ by country and region. Easter has its own calculator here.'], ['Which years repeat the same calendar?', '2027 is the same as 2021 and 2010. A common year repeats after 6 or 11 years.']],
    },
  },
  'zodiac-sign-calculator': {
    fields: [date('d', 'Date of birth', '1995-02-10')],
    run: ({ s }) => {
      const d = utc(s.d);
      const [y, md] = [d.getUTCFullYear(), (d.getUTCMonth() + 1) * 100 + d.getUTCDate()];
      const S: [number, string, string][] = [[120, 'Capricorn ♑', 'Earth'], [219, 'Aquarius ♒', 'Air'], [321, 'Pisces ♓', 'Water'], [420, 'Aries ♈', 'Fire'], [521, 'Taurus ♉', 'Earth'], [621, 'Gemini ♊', 'Air'], [723, 'Cancer ♋', 'Water'], [823, 'Leo ♌', 'Fire'], [923, 'Virgo ♍', 'Earth'], [1023, 'Libra ♎', 'Air'], [1122, 'Scorpio ♏', 'Water'], [1222, 'Sagittarius ♐', 'Fire']];
      const west = S.find(([k]) => md < k) ?? S[0];
      const rows: [string, Cell][] = [['Star sign', west[1]], ['Element', west[2]]];
      if (y >= 1900 && y <= 2100) {
        const cy = Number(new Intl.DateTimeFormat('en-u-ca-chinese', { year: 'numeric', timeZone: 'UTC' }).formatToParts(d).find((p) => (p.type as string) === 'relatedYear')?.value);
        const animals = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
        const k = (((cy - 4) % 60) + 60) % 60;
        if (Number.isFinite(cy)) rows.push(['Chinese zodiac', animals[k % 12]], ['Chinese element', `${k % 2 ? 'Yin' : 'Yang'} ${['Wood', 'Fire', 'Earth', 'Metal', 'Water'][Math.floor((k % 10) / 2)]}`], ['Chinese year', String(cy)]);
      }
      rows.push(['Birthstone', ['Garnet', 'Amethyst', 'Aquamarine', 'Diamond', 'Emerald', 'Pearl', 'Ruby', 'Peridot', 'Sapphire', 'Opal', 'Topaz', 'Turquoise'][d.getUTCMonth()]], ['Birth flower', ['Carnation', 'Violet', 'Daffodil', 'Daisy', 'Lily of the valley', 'Rose', 'Larkspur', 'Gladiolus', 'Aster', 'Marigold', 'Chrysanthemum', 'Narcissus'][d.getUTCMonth()]], ['Born on a', WEEKDAYS[d.getUTCDay()]]);
      return { rows };
    },
    about: {
      seo: 'Zodiac Sign Calculator: Star Sign and Chinese',
      intro: 'A zodiac sign calculator that finds your star sign, Chinese zodiac animal and element, birthstone and birth flower from your date of birth.',
      notes: ['The Chinese year starts at the lunar new year between 21 January and 20 February, which is taken into account.', 'Star signs change around the 20th of the month. On the boundary day the exact time decides, which differs from year to year.', 'Chinese signs are shown for 1900 to 2100.'],
      example: '10 February 1995\nAquarius, Yin Wood Pig',
      faq: [['I was born in January. What is my Chinese sign?', 'Usually the animal of the year before, because the new year had not started yet. The result here allows for that.'], ['What if I was born on the cusp?', 'Look at both signs, or have a birth chart made with the exact time and place.'], ['Is astrology science?', 'No. Studies find no link between star signs and character. Enjoy it as a tradition.']],
    },
  },
  'excel-date-converter': {
    fields: [select('m', 'Convert', [['n', 'Excel number to date'], ['d', 'Date to Excel number']]), num('v', 'Excel number', 46000.5, { min: 0, max: 2958465.99999, when: (r) => r.m === 'n' }), moment('t', 'Date and time', '2025-12-09T12:00', { when: (r) => r.m === 'd' }), select('b', 'Date system', [['1900', '1900 (Windows, Mac, Google Sheets)'], ['1904', '1904 (old Mac files)']])],
    run: ({ n, s }) => {
      const mac = s.b === '1904';
      // Excel believes 1900 was a leap year: day 60 is a 29 February that never was.
      const zero = mac ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
      let v: number;
      if (s.m === 'n') v = n.v;
      else {
        v = (wall(s.t).getTime() - zero) / DAY;
        if (!mac && v < 61) v -= 1;
        if (v < (mac ? 0 : 1)) throw new Error(`Excel has no dates before ${mac ? '1 January 1904' : '1 January 1900'}.`);
      }
      if (!mac && Math.floor(v) === 60) return { rows: [['Date', '29 February 1900']], note: 'This day never existed. Excel includes it on purpose, to stay compatible with Lotus 1-2-3.' };
      const d = new Date(Math.round((zero + (!mac && v < 60 ? v + 1 : v) * DAY) / 1000) * 1000);
      const time = d.toISOString().slice(11, 19);
      return { rows: [['Date', !mac && v < 1 ? 'No date, only a time' : day(d)], ['Time', time], ['ISO 8601', `${d.toISOString().slice(0, 10)}T${time}`], ['Excel number', fix(v, 8)], ['In the other system', mac ? fix(v + 1462, 8) : v >= 1462 ? fix(v - 1462, 8) : 'Before its first day'], ['Unix time (as UTC)', plainNumber(d.getTime() / 1000)], ['As a formula', `=DATE(${d.getUTCFullYear()},${d.getUTCMonth() + 1},${d.getUTCDate()})+TIME(${d.getUTCHours()},${d.getUTCMinutes()},${d.getUTCSeconds()})`]] };
    },
    about: {
      seo: 'Excel Date Converter: Serial Number to Date',
      intro: 'An Excel date converter that turns serial numbers such as 46000.5 into a date and time and back, for the 1900 and 1904 date systems.',
      notes: ['Excel stores a date as the number of days since the start of 1900. The part after the point is the time: 0.5 is noon.', 'Google Sheets uses the same numbers from 1 March 1900 on.', 'Excel dates have no time zone. The Unix time here reads them as UTC.'],
      example: '46000.5\n9 December 2025, 12:00',
      faq: [['Why do I see a number instead of a date?', 'The cell is formatted as a number. Choose a date format, and the value stays the same.'], ['How do I convert it in code?', 'Unix seconds = (serial − 25569) × 86400, for the 1900 system.'], ['Why are my dates four years off?', 'The file uses the 1904 system. The difference is 1,462 days.']],
    },
  },
  'filetime-converter': {
    fields: [text('v', 'Value', '133801632000000000'), select('u', 'It is a', Object.entries(EPOCHS).map(([k, [l]]): [string, string] => [k, l]))],
    run: ({ s }) => {
      const t = s.v.trim().replace(/[\s,_]/g, '');
      if (!/^(-?\d{1,25}|0x[0-9a-f]{1,16})$/i.test(t)) throw new Error('Enter a whole number, or a hexadecimal one starting with 0x.');
      const [, start, step] = EPOCHS[s.u];
      const at = BigInt(t) * step + start;
      const ms = Number((at - 116444736000000000n) / 10000n);
      const d = new Date(ms);
      if (at < EPOCHS.ticks[1] || !(d.getUTCFullYear() >= 1 && d.getUTCFullYear() <= 9999)) throw new Error('That is outside the years 1 to 9999. Check which kind of timestamp it is.');
      return { rows: [['UTC', { show: d.toISOString().replace('T', ' ').replace('Z', ' UTC'), copy: d.toISOString() }], ['Weekday', WEEKDAYS[d.getUTCDay()]], ...Object.entries(EPOCHS).map(([, [l, a, b]]): [string, Cell] => { const x = (at - a) / b; return [l, String(x)]; }), ['FILETIME in hex', at >= 0n ? `0x${at.toString(16).toUpperCase().padStart(16, '0')}` : 'Before 1601']] };
    },
    about: {
      seo: 'FILETIME Converter: LDAP, .NET Ticks, WebKit',
      intro: 'A FILETIME converter that turns Windows, LDAP, .NET, Chrome, Apple Cocoa, HFS+ and NTP timestamps into a date and into one another, exactly.',
      notes: ['FILETIME counts steps of 100 nanoseconds from 1601. Active Directory uses it for `lastLogonTimestamp` and `pwdLastSet`.', 'Chrome history uses microseconds from the same start, and .NET ticks 100 nanoseconds from the year 1.', 'Whole numbers of any length are kept exactly, without rounding.'],
      example: '133801632000000000\n2025-01-01 00:00:00 UTC',
      faq: [['What does 9223372036854775807 mean in Active Directory?', 'Never. It is the largest possible value and is used for accounts that do not expire.'], ['How do I tell the types apart?', 'By length: today Unix seconds have 10 digits, milliseconds 13, WebKit 17 and FILETIME and ticks 18.'], ['Is the time zone included?', 'No, all of these count in UTC, except .NET ticks, which may be local time.']],
    },
  },
  'discord-timestamp-generator': {
    lead: false,
    fields: [moment('t', 'Date and time', '2027-01-01T20:00'), zone('z', 'UTC')],
    run: ({ s }) => {
      const d = DateTime.fromISO(s.t, { zone: s.z }).setLocale('en-GB');
      if (!d.isValid) throw new Error('Enter a valid date and time.');
      const u = Math.floor(d.toSeconds());
      const F: [string, string, string][] = [['t', 'Short time', 'HH:mm'], ['T', 'Long time', 'HH:mm:ss'], ['d', 'Short date', 'dd/MM/yyyy'], ['D', 'Long date', 'd MMMM yyyy'], ['f', 'Date and time', 'd MMMM yyyy HH:mm'], ['F', 'With weekday', 'EEEE, d MMMM yyyy HH:mm']];
      return { rows: [...F.map(([k, l]): [string, Cell] => [l, `<t:${u}:${k}>`]), ['Relative, such as “in 2 hours”', `<t:${u}:R>`], ['Unix time', plainNumber(u)]], table: { caption: 'How they look', head: ['Code', 'A reader in this time zone sees'], rows: F.map(([k, , p]) => [`<t:${u}:${k}>`, d.toFormat(p)]) } };
    },
    about: {
      seo: 'Discord Timestamp Generator',
      intro: 'A Discord timestamp generator that makes codes such as `<t:1798833600:R>` which show every reader the right time in their own time zone.',
      how: ['Pick the date, the time and the time zone you mean.', 'Copy the code of the style you like.', 'Paste it into a Discord message. It turns into a time once you send it.'],
      notes: ['Each reader sees the time in their own zone and language.', '`R` counts down or up by itself: “in 2 hours”, later “3 days ago”.', 'Works in messages, embeds and server descriptions, but not in titles of embeds or in channel names.'],
      example: '1 January 2027, 20:00 UTC\n<t:1798833600:F>',
      faq: [['Why do I see the code instead of a time?', 'It was put into a code block, or a character is missing. Paste it as plain text.'], ['Can I use it for a countdown?', 'Yes, with the relative style. Discord updates it about once a minute.'], ['Does it work in other apps?', 'No, only in Discord. Slack has a similar feature with another syntax.']],
    },
  },
  'military-time-converter': {
    fields: [text('t', 'Time', '2:30 PM', { hint: 'Such as 1430, 14:30 or 2:30 PM.' })],
    run: ({ s }) => {
      const m = parseClock(s.t) % 1440;
      const [h, mm] = [Math.floor(m / 60), m % 60];
      const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
      const say = (x: number) => (x < 20 ? ONES[x] : `${['', '', 'twenty', 'thirty', 'forty', 'fifty'][Math.floor(x / 10)]}${x % 10 ? `-${ONES[x % 10]}` : ''}`);
      const spoken = `${h < 10 ? `zero ${say(h)}` : say(h)} ${mm === 0 ? 'hundred' : mm < 10 ? `zero ${say(mm)}` : say(mm)} hours`;
      return { rows: [['Military', { show: `${two(h)}${two(mm)} hours`, copy: `${two(h)}${two(mm)}` }], ['24-hour', clock(m)], ['12-hour', clock12(m)], ['Spoken', spoken]], table: { caption: 'Full hours', head: ['12-hour', 'Military', '24-hour'], rows: Array.from({ length: 24 }, (_, i) => [clock12(i * 60), `${two(i)}00`, clock(i * 60)]) } };
    },
    about: {
      seo: 'Military Time Converter and Chart',
      intro: 'A military time converter between 1430, 14:30 and 2:30 PM that also writes out how the time is spoken, with a chart of all 24 hours.',
      notes: ['From 1 PM to 11:59 PM add 12 to the hour. From 12 AM to 12:59 AM the hour is 00.', 'Military time has no colon and always four digits: 0905.', 'Midnight is 0000 at the start of a day. 2400 is sometimes used for its end.'],
      example: '2:30 PM\n1430 hours, spoken fourteen thirty hours',
      faq: [['Is 12 PM noon or midnight?', 'Noon, 1200. Midnight is 12 AM, 0000.'], ['What does Zulu mean after a time?', 'UTC. 1430Z is 14:30 in UTC, whatever the local time.'], ['What is 1900 in normal time?', '7:00 PM.']],
    },
  },
  'calendar-converter': {
    lead: false,
    fields: [date('d', 'Date', '2026-03-20')],
    run: ({ s }) => {
      const d = utc(s.d);
      if (d.getUTCFullYear() < 1000) throw new Error('Enter a date from the year 1000 on.');
      const C: [string, string][] = [['Islamic (Umm al-Qura)', 'islamic-umalqura'], ['Islamic (tabular)', 'islamic-civil'], ['Hebrew', 'hebrew'], ['Persian (Solar Hijri)', 'persian'], ['Indian national (Saka)', 'indian'], ['Buddhist (Thailand)', 'buddhist'], ['Japanese era', 'japanese'], ['Minguo (Taiwan)', 'roc'], ['Coptic', 'coptic'], ['Ethiopian', 'ethiopic']];
      const rows = C.map(([l, c]): [string, Cell] => [l, new Intl.DateTimeFormat(`en-GB-u-ca-${c}`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d).replace(/ ERA\d$/, '')]);
      const p = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).formatToParts(d);
      const get = (t: string) => p.find((x) => (x.type as string) === t)?.value ?? '';
      const j = plus(d, -(Math.floor(d.getUTCFullYear() / 100) - Math.floor(d.getUTCFullYear() / 400) - 2 - (d.getUTCFullYear() % 100 === 0 && d.getUTCFullYear() % 400 !== 0 && dayOfYear(d) < 60 ? 1 : 0)));
      return { rows: [['Gregorian', day(d)], ...rows, ['Chinese', `Month ${get('month').replace('bis', ', leap')}, day ${get('day')} of the year that began in ${get('relatedYear')}`], ['Julian (old style)', `${j.getUTCDate()} ${MONTHS[j.getUTCMonth()]} ${j.getUTCFullYear()}`]] };
    },
    about: {
      seo: 'Calendar Converter: Hijri, Hebrew, Persian, Saka',
      intro: 'A calendar converter that shows a date in the Islamic, Hebrew, Persian, Indian, Buddhist, Japanese, Chinese, Ethiopian and Julian calendars.',
      notes: ['Uses the calendars built into your browser, so nothing is downloaded.', 'Islamic months begin with the sighting of the new moon in many countries, so the local date can differ by a day or two.', 'Islamic and Hebrew days begin at sunset. The result is for the daytime of the date you entered.'],
      example: '20 March 2026\n1 Shawwal 1447, 2 Nisan 5786',
      faq: [['Which Islamic calendar should I use?', 'Umm al-Qura is the official one in Saudi Arabia. Religious dates elsewhere depend on local moon sighting.'], ['Why is the Hijri year shorter?', 'It has twelve lunar months, 354 or 355 days, so holidays move back about 11 days a year.'], ['What is the Julian calendar still used for?', 'Several Orthodox churches use it for their feasts. It is 13 days behind until the year 2100.']],
    },
  },
  'quarter-calculator': {
    fields: [date('d', 'Date', '2026-08-15'), select('m', 'Financial year starts in', MONTHS.map((x, i): [string, string] => [String(i + 1), x]), '4')],
    run: ({ s }) => {
      const d = utc(s.d);
      const [y, mo] = [d.getUTCFullYear(), d.getUTCMonth() + 1];
      const st = Number(s.m);
      const span = (offset: number): [number, Date, Date, number] => {
        const k = (mo - offset + 12) % 12;
        const q = Math.floor(k / 3);
        const start = ymd(y, mo - (k % 3), 1);
        return [q + 1, start, plus(ymd(y, mo - (k % 3) + 3, 1), -1), mo >= offset ? y : y - 1];
      };
      const [cq, cs, ce] = span(1);
      const [fq, fs, fe, fy] = span(st);
      const label = st === 1 ? `${fy}` : `${fy}/${two((fy + 1) % 100)}`;
      return { rows: [['Calendar quarter', `Q${cq} ${y}`], ['It runs from', day(cs)], ['To', day(ce)], ['Financial quarter', `Q${fq} ${label}`], ['Financial quarter from', day(fs)], ['Financial quarter to', day(fe)], ['Days left in the financial quarter', Math.round((fe.getTime() - d.getTime()) / DAY)], ['Financial year ends', day(plus(ymd(fy + 1, st, 1), -1))], ['Half year', `H${mo <= 6 ? 1 : 2} ${y}`]] };
    },
    about: {
      seo: 'Quarter Calculator: Calendar and Fiscal Quarters',
      intro: 'A quarter calculator that tells you the calendar quarter and the financial quarter of a date for a financial year that starts in any month.',
      notes: ['India, the UK government and Japan start the financial year in April, the US government in October and Australia in July.', 'A year such as 2026/27 starts in 2026. The US government names it after the year in which it ends.', 'Retailers often use 13-week quarters instead, which do not follow the months.'],
      example: '15 August 2026, financial year from April\nQ3 2026 by the calendar, Q2 2026/27 by the financial year',
      faq: [['Which months are in Q1?', 'January to March by the calendar. With a year from April it is April to June.'], ['How many days does a quarter have?', '90 to 92.'], ['What is an assessment year in India?', 'The year after the financial year, in which its income is taxed. Income of 2026–27 is assessed in 2027–28.']],
    },
  },
  'recurring-date-calculator': {
    fields: [date('d', 'First date', '2027-01-31'), num('n', 'Every', 1, { min: 1, max: 1000, int: true }), select('u', 'Unit', [['d', 'Days'], ['w', 'Weeks'], ['m', 'Months'], ['y', 'Years']], 'm'), num('c', 'How many dates', 12, { min: 1, max: 1000, int: true }), select('k', 'On weekends', [['keep', 'Keep the date'], ['after', 'Move to Monday'], ['before', 'Move to Friday']])],
    run: ({ n, s }) => {
      const a = utc(s.d);
      const list: Date[] = [];
      for (let i = 0; i < n.c; i++) {
        let d: Date;
        if (s.u === 'd' || s.u === 'w') d = plus(a, i * n.n * (s.u === 'w' ? 7 : 1));
        else {
          const months = a.getUTCMonth() + i * n.n * (s.u === 'y' ? 12 : 1);
          const end = plus(ymd(a.getUTCFullYear(), months + 2, 1), -1);
          d = ymd(a.getUTCFullYear(), months + 1, Math.min(a.getUTCDate(), end.getUTCDate()));
        }
        const w = d.getUTCDay();
        if (s.k === 'after') d = plus(d, w === 6 ? 2 : w === 0 ? 1 : 0);
        if (s.k === 'before') d = plus(d, w === 6 ? -1 : w === 0 ? -2 : 0);
        if (d.getUTCFullYear() > 9999 || d.getUTCFullYear() < 1) throw new Error('The dates go beyond the year 9999. Ask for fewer.');
        list.push(d);
      }
      return { rows: [['Last date', day(list[list.length - 1])], ['Dates', list.length]], text: list.map((d) => d.toISOString().slice(0, 10)).join('\n'), textLabel: 'As a list', file: 'dates.txt', table: { caption: 'Dates', head: ['#', 'Date', 'Weekday', 'ISO week'], rows: list.map((d, i) => [i + 1, day(d), WEEKDAYS[d.getUTCDay()], isoWeek(d)[1]]) } };
    },
    about: {
      seo: 'Recurring Date Calculator and Date List',
      intro: 'A recurring date calculator that lists every date in a series, such as monthly on the 31st or every two weeks, and can avoid weekends.',
      notes: ['If a month is too short, the last day of that month is used, and the next one returns to the original day.', 'Moving a weekend date does not shift the dates after it.', 'Copy the list as ISO dates or download the table as CSV for a spreadsheet.'],
      example: '31 January 2027, monthly\n31 Jan, 28 Feb, 31 Mar, 30 Apr …',
      faq: [['Can I put the dates into my calendar?', 'Most calendars import CSV files. For a simple series their own repeat setting is quicker.'], ['Are public holidays skipped?', 'No, only weekends if you choose so.'], ['How do I list all Mondays of a year?', 'Start with the first Monday and choose every 1 week and 52 dates.']],
    },
  },
  'age-milestone-calculator': {
    fields: [moment('t', 'Born on', '1995-02-10T08:30')],
    run: ({ s }) => {
      const b = wall(s.t);
      const at = (l: string, ms: number): Cell[] | null => {
        const d = new Date(b.getTime() + ms);
        return d.getUTCFullYear() > 9999 || Number.isNaN(d.getTime()) ? null : [l, day(d), d.toISOString().slice(11, 16)];
      };
      const list = [at('1,000 days', 1e3 * DAY), at('100 million seconds', 1e11), at('5,000 days', 5e3 * DAY), at('10,000 days', 1e4 * DAY), at('1,000 weeks', 7e3 * DAY), at('250,000 hours', 9e11), at('1 billion seconds', 1e12), at('15,000 days', 15e3 * DAY), at('20 million minutes', 1.2e12), at('500,000 hours', 1.8e12), at('20,000 days', 2e4 * DAY), at('2 billion seconds', 2e12), at('25,000 days', 25e3 * DAY), at('30,000 days', 3e4 * DAY)].filter((x) => x !== null);
      if (!list.length) throw new Error('Enter an earlier date.');
      list.sort((x, y) => String((x[1] as { copy: string }).copy).localeCompare((y[1] as { copy: string }).copy));
      const hit = (l: string) => list.find((r) => r[0] === l)?.[1] ?? 'After the year 9999';
      return { rows: [['10,000 days old', hit('10,000 days')], ['1 billion seconds old', hit('1 billion seconds')], ['Half birthday', `${Math.min(b.getUTCDate(), plus(ymd(2001, ((b.getUTCMonth() + 6) % 12) + 2, 1), -1).getUTCDate())} ${MONTHS[(b.getUTCMonth() + 6) % 12]}`]], table: { caption: 'All milestones', head: ['Milestone', 'Date', 'Time'], rows: list } };
    },
    about: {
      seo: 'Age Milestone Calculator: 10,000 Days Old',
      intro: 'An age milestone calculator that finds the day you turn 10,000 days, 1 billion seconds or 500,000 hours old, for birthdays nobody expects.',
      notes: ['A billion seconds is about 31 years and 8 months. 10,000 days is 27 years and 4 to 5 months.', 'Without the time of birth, enter 12:00. The date is then right to within half a day.', 'Clock changes and leap seconds are ignored.'],
      example: 'Born 10 February 1995, 08:30\n10,000 days old on 28 June 2022',
      faq: [['How old am I in days today?', 'Use the age calculator, which counts days, weeks and months up to today.'], ['How long is a million seconds?', 'Only 11 and a half days. A billion is a thousand times as long.'], ['Is my date of birth stored?', 'No, it never leaves this page.']],
    },
  },
  'meeting-time-planner': {
    fields: [area('z', 'Time zones, one per line', 'Europe/London\nAmerica/New_York\nAsia/Kolkata', { rows: 5, hint: 'Names such as Asia/Kolkata. The first one leads the table.' }), date('d', 'Date', '2026-03-16'), num('a', 'Working day from (hour)', 9, { min: 0, max: 23, int: true }), num('b', 'To (hour)', 19, { min: 1, max: 24, int: true })],
    run: ({ n, s }) => {
      if (n.b <= n.a) throw new Error('The working day must end after it starts.');
      const list = s.z.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!list.length) throw new Error('Enter at least one time zone.');
      if (list.length > 12) throw new Error('Enter at most 12 time zones.');
      const zs = list.map((l) => {
        const hit = ZONES.find((z) => z.toLowerCase() === l.toLowerCase().replace(/\s+/g, '_')) ?? ZONES.find((z) => z.toLowerCase().endsWith(`/${l.toLowerCase().replace(/\s+/g, '_')}`));
        if (hit) return hit;
        if (DateTime.utc().setZone(l).isValid && /^[a-z]+\/[\w/+-]+$/i.test(l)) return l;
        throw new Error(`“${l.slice(0, 40)}” is not a time zone. Use a city such as Berlin, or a name such as Europe/Berlin.`);
      });
      const start = DateTime.fromISO(s.d, { zone: zs[0] });
      const rows = Array.from({ length: 24 }, (_, i) => start.set({ hour: i })).map((t) => {
        const local = zs.map((z) => t.setZone(z).setLocale('en-GB'));
        const good = local.filter((x) => x.hour >= n.a && x.hour < n.b && x.weekday < 6).length;
        return { local, good };
      });
      const best = Math.max(...rows.map((r) => r.good));
      const top = rows.filter((r) => r.good === best).map((r) => r.local[0].toFormat('HH:mm'));
      return { rows: [['Best start times', best ? top.join(', ') : 'None'], ['People at work then', `${best} of ${zs.length}`]], table: { caption: `Hours of the day in ${zs[0]}`, head: [...zs.map((z) => z.split('/').pop()!.replace(/_/g, ' ')), 'At work'], rows: rows.map((r) => [...r.local.map((x) => (x.toISODate() === r.local[0].toISODate() ? x.toFormat('HH:mm') : x.toFormat('HH:mm (ccc)'))), `${r.good} of ${zs.length}${r.good === zs.length ? ' ✓' : ''}`]) } };
    },
    about: {
      seo: 'Meeting Time Planner Across Time Zones',
      intro: 'A meeting time planner that lines up the hours of several cities on one date and finds the start times when most people are at work.',
      how: ['List the cities or time zones, one per line, with your own first.', 'Choose the date and the hours people work.', 'Read the best start times, or look for the ticks in the table.'],
      notes: ['Clock changes are included for the date you choose. Europe and the US change on different weekends.', 'Saturday and Sunday count as days off.', 'City names such as Berlin work when a time zone is named after them. For others use the zone, such as Asia/Kolkata for Delhi.'],
      example: 'London, New York, Kolkata\nBest start: 13:00 in London',
      faq: [['What if there is no good time for all?', 'Take turns with the awkward hour, or record the meeting. The table shows who would suffer when.'], ['How do I send the time to others?', 'As a calendar invitation. Their calendar converts it into local time.'], ['Why does my regular meeting move by an hour in March?', 'Because one country has changed its clocks and the other has not yet.']],
    },
  },
};

export default specs;
