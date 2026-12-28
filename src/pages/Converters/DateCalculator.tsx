import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, EmptyState, Field, Input, KeyValueList, Output, Panel, Segmented, Select, TextArea, TwoPane } from '../../ui';
import { noun, plural } from '../../utils/text';

/* ---- Date maths (pure; exercised by scripts/check-requested3.mjs) ------- */

const UNITS = ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds'] as const;
type Unit = (typeof UNITS)[number];
type Amounts = Record<Unit, number>;

const WALL = "yyyy-MM-dd'T'HH:mm:ss";
const MAX_AMOUNT = 1_000_000;

type Start = { dt: DateTime; note: string } | { error: string };

/**
 * Reads a datetime-local value as wall-clock time in `zone`. A time inside a
 * spring-forward gap does not exist, and one inside a fall-back overlap exists
 * twice; Luxon would quietly pick for us, so both are reported.
 */
function parseStart(value: string, zone: string): Start {
  const dt = DateTime.fromISO(value, { zone });
  const wall = DateTime.fromISO(value, { zone: 'utc' });
  if (!wall.isValid) return { error: 'Enter a date and time.' };
  if (!dt.isValid) return { error: `"${zone}" is not a time zone this browser knows.` };
  const key = wall.toFormat(WALL);
  if (dt.toFormat(WALL) !== key) return { error: `${wall.toFormat('HH:mm')} does not exist in ${zone} on ${wall.toISODate()}, because the clocks go forward then.` };
  // In an overlap, use the earlier of the two moments, whichever one Luxon picked.
  const earlier = dt.minus({ hours: 1 });
  const first = earlier.toFormat(WALL) === key ? earlier : dt;
  const twice = first !== dt || dt.plus({ hours: 1 }).toFormat(WALL) === key;
  return { dt: first, note: twice ? `${wall.toFormat('HH:mm')} happens twice in ${zone} on ${wall.toISODate()}, because the clocks go back. The first one (UTC${first.toFormat('ZZ')}) is used.` : '' };
}

/** Whole numbers only; a blank field is 0. */
function readAmounts(fields: Record<Unit, string>): Amounts | { error: string } {
  const out = {} as Amounts;
  for (const u of UNITS) {
    const s = fields[u].trim();
    if (s && !/^[+-]?\d+$/.test(s)) return { error: `${u[0].toUpperCase()}${u.slice(1)} must be a whole number.` };
    const n = s ? Number(s) : 0;
    if (Math.abs(n) > MAX_AMOUNT) return { error: `Keep each amount under ${MAX_AMOUNT.toLocaleString()}.` };
    out[u] = n;
  }
  return out;
}

interface Shifted {
  dt: DateTime;
  /** The start day does not exist in the month reached (Jan 31 + 1 month), so the last day was used. */
  clamped: boolean;
  /** The calendar step landed in a spring-forward gap and Luxon moved it on by the gap. */
  gap: boolean;
}

/**
 * Luxon's order, which the page explains: years and months together (a day
 * past the end of the month becomes the last day), then weeks and days on the
 * calendar, keeping the clock time, then hours, minutes and seconds as
 * elapsed time.
 */
function shift(start: DateTime, amounts: Amounts, sign: 1 | -1): Shifted {
  const a = Object.fromEntries(UNITS.map((u) => [u, sign * amounts[u]])) as Amounts;
  const ym = start.plus({ years: a.years, months: a.months });
  const calendar = { years: a.years, months: a.months, weeks: a.weeks, days: a.days };
  const onCalendar = start.plus(calendar);
  const wanted = DateTime.fromFormat(start.toFormat(WALL), WALL, { zone: 'utc' }).plus(calendar);
  return {
    dt: start.plus(a),
    clamped: ym.day !== start.day,
    gap: onCalendar.toFormat(WALL) !== wanted.toFormat(WALL),
  };
}

/** "30 days, 23 hours" from milliseconds; sign dropped. */
function formatElapsed(ms: number): string {
  let s = Math.round(Math.abs(ms) / 1000);
  const parts: [number, string][] = [];
  for (const [size, unit] of [[86400, noun('day')], [3600, noun('hour')], [60, noun('minute')], [1, noun('second')]] as const) {
    const n = Math.floor(s / size);
    s -= n * size;
    if (n) parts.push([n, unit]);
  }
  return parts.length ? parts.map(([n, u]) => plural(n, u)).join(', ') : '0 seconds';
}

/** Facts about one instant, in its own zone. */
function describe(dt: DateTime) {
  return {
    iso: dt.toISO({ suppressMilliseconds: true }) ?? '',
    weekday: dt.setLocale('en-GB').weekdayLong ?? '',
    isoWeek: `${dt.weekYear}-W${String(dt.weekNumber).padStart(2, '0')}`,
    dayOfYear: dt.ordinal,
    unix: dt.toUnixInteger(),
  };
}

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 for a valid YYYY-MM-DD, else null. */
function epochDay(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = DateTime.fromISO(iso, { zone: 'utc' });
  return d.isValid ? Math.round(d.toMillis() / DAY_MS) : null;
}

/** 1 = Monday … 7 = Sunday. 1970-01-01 was a Thursday. */
const isoWeekday = (day: number) => ((((day + 3) % 7) + 7) % 7) + 1;

/**
 * Holiday dates from free text: every YYYY-MM-DD on a line counts, so
 * "2025-12-25 Christmas Day" works. Lines with no valid date are returned in `bad`.
 */
function parseHolidays(text: string): { days: number[]; bad: string[] } {
  const days = new Set<number>();
  const bad: string[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const found = [...line.matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => epochDay(m[0]));
    if (!found.length || found.some((d) => d === null)) bad.push(line.trim());
    for (const d of found) if (d !== null) days.add(d);
  }
  return { days: [...days], bad };
}

interface BusinessDays {
  business: number;
  calendar: number;
  weekend: number;
  /** Holidays that fell on a weekday inside the range (a weekend holiday removes nothing). */
  holidays: number;
  reversed: boolean;
}

/** Monday to Friday days from `startISO` to `endISO`, both included (as NETWORKDAYS counts), less holidays. */
function businessDays(startISO: string, endISO: string, holidayDays: number[]): BusinessDays | null {
  const s = epochDay(startISO);
  const e = epochDay(endISO);
  if (s === null || e === null) return null;
  const [a, b] = s <= e ? [s, e] : [e, s];
  const calendar = b - a + 1;
  let weekdays = Math.floor(calendar / 7) * 5;
  for (let i = 0; i < calendar % 7; i++) if (isoWeekday(a + i) <= 5) weekdays++;
  const holidays = holidayDays.filter((d) => d >= a && d <= b && isoWeekday(d) <= 5).length;
  return { business: weekdays - holidays, calendar, weekend: calendar - weekdays, holidays, reversed: e < s };
}

/* ---- Page ---------------------------------------------------------------- */

const LABELS: Record<Unit, string> = { years: 'Years', months: 'Months', weeks: 'Weeks', days: 'Days', hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds' };
const EMPTY = Object.fromEntries(UNITS.map((u) => [u, ''])) as Record<Unit, string>;

const localZone = () => DateTime.local().zoneName || 'UTC';
const nowValue = () => DateTime.now().toFormat("yyyy-MM-dd'T'HH:mm");
const today = () => DateTime.now().toISODate() ?? '';

const zoneList = (() => {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  const all = supported ? supported('timeZone') : [];
  return [...new Set([localZone(), 'UTC', ...all])];
})();

export default function DateCalculator() {
  const [start, setStart] = useState(nowValue);
  const [zone, setZone] = useState(localZone);
  const [op, setOp] = useState<'add' | 'subtract'>('add');
  const [fields, setFields] = useState<Record<Unit, string>>({ ...EMPTY, months: '1' });

  const [from, setFrom] = useState(today);
  const [to, setTo] = useState('');
  const [holidayText, setHolidayText] = useState('');

  const calc = useMemo((): { error: string; field: 'start' | 'amounts' } | { start: { dt: DateTime; note: string }; shifted: Shifted } | null => {
    if (!start) return null;
    const parsed = parseStart(start, zone);
    if ('error' in parsed) return { error: parsed.error, field: 'start' };
    const amounts = readAmounts(fields);
    if ('error' in amounts) return { error: amounts.error, field: 'amounts' };
    const shifted = shift(parsed.dt, amounts, op === 'add' ? 1 : -1);
    if (!shifted.dt.isValid) return { error: 'That result is outside the range of dates this tool can show.', field: 'amounts' };
    return { start: parsed, shifted };
  }, [start, zone, op, fields]);

  const holidays = useMemo(() => parseHolidays(holidayText), [holidayText]);
  const span = useMemo(() => (from && to ? businessDays(from, to, holidays.days) : null), [from, to, holidays]);

  const result = calc && 'shifted' in calc ? calc : null;
  const info = result ? describe(result.shifted.dt) : null;
  const rows = info && result
    ? [
        { label: 'Result', value: result.shifted.dt.setLocale('en-GB').toFormat('cccc d LLLL yyyy, HH:mm:ss'), mono: false },
        { label: 'ISO 8601', value: info.iso },
        { label: 'Weekday', value: info.weekday, mono: false },
        { label: 'ISO week', value: info.isoWeek },
        { label: 'Day of year', value: String(info.dayOfYear) },
        { label: 'Unix timestamp', value: String(info.unix) },
        { label: 'UTC offset', value: `UTC${result.shifted.dt.toFormat('ZZ')} (${result.shifted.dt.offsetNameShort ?? result.shifted.dt.toFormat('ZZZZ')})` },
        { label: 'Elapsed time', value: formatElapsed(result.shifted.dt.diff(result.start.dt).toMillis()) },
      ]
    : [];

  const notes: string[] = [];
  if (result) {
    const { dt } = result.shifted;
    if (result.start.note) notes.push(result.start.note);
    if (result.shifted.clamped) notes.push(`There is no day ${result.start.dt.day} in the month reached, so the last day of that month is used before any weeks or days are added.`);
    if (result.shifted.gap) notes.push(`The clock time reached falls in a gap when the clocks go forward in ${zone}, so it is moved on by the length of the gap.`);
    if (result.start.dt.offset !== dt.offset) notes.push(`The UTC offset changes from UTC${result.start.dt.toFormat('ZZ')} to UTC${dt.toFormat('ZZ')} between the two dates. Days keep the clock time; hours, minutes and seconds are counted as elapsed time.`);
  }

  const spanRows = span
    ? [
        { label: 'Business days', value: plural(span.business, 'business day') },
        { label: 'Calendar days', value: plural(span.calendar, 'day') },
        { label: 'Weekend days', value: plural(span.weekend, 'weekend day') },
        { label: 'Holidays excluded', value: plural(span.holidays, 'weekday holiday') },
      ]
    : [];

  const setField = (u: Unit, v: string) => setFields((f) => ({ ...f, [u]: v }));

  return (
    <ToolPage id="date_calc">
      <Panel title="Add or subtract time">
        <TwoPane>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Start date and time"
                htmlFor="dc-start"
                error={calc && 'field' in calc && calc.field === 'start' ? calc.error : undefined}
                actions={
                  <Button size="sm" variant="ghost" onClick={() => setStart(nowValue())}>
                    Now
                  </Button>
                }
              >
                <Input id="dc-start" type="datetime-local" step={1} value={start} onChange={(e) => setStart(e.target.value)} />
              </Field>
              <Field label="Time zone" htmlFor="dc-zone">
                <Select id="dc-zone" value={zone} onChange={(e) => setZone(e.target.value)}>
                  {zoneList.map((z) => (
                    <option key={z} value={z}>
                      {z.replace(/_/g, ' ')}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Segmented
              label="Add or subtract"
              value={op}
              onChange={setOp}
              options={[
                { value: 'add', label: 'Add' },
                { value: 'subtract', label: 'Subtract' },
              ]}
            />
            <fieldset>
              <legend className="sr-only">Amount of time</legend>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
                {UNITS.map((u) => (
                  <Field key={u} label={LABELS[u]} htmlFor={`dc-${u}`}>
                    <Input id={`dc-${u}`} inputMode="numeric" value={fields[u]} placeholder="0" onChange={(e) => setField(u, e.target.value)} />
                  </Field>
                ))}
              </div>
            </fieldset>
            {calc && 'field' in calc && calc.field === 'amounts' && <Callout tone="error">{calc.error}</Callout>}
            <p className="text-xs text-muted">
              Years and months are applied first; a day that does not exist in the month reached becomes the last day of it, so 31 January plus one month is 28 or 29 February. Weeks and days then move the calendar and keep the clock time. Hours, minutes and seconds are exact elapsed time.
            </p>
          </div>
          <div className="space-y-3">
            <Output label="Result" copyText={rows.map((r) => `${r.label}: ${r.value}`).join('\n')}>
              {rows.length ? <KeyValueList items={rows} /> : <EmptyState>Pick a start date and time</EmptyState>}
            </Output>
            {notes.map((n) => (
              <Callout key={n}>{n}</Callout>
            ))}
          </div>
        </TwoPane>
      </Panel>

      <Panel title="Business days between two dates">
        <TwoPane>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Start date" htmlFor="dc-from">
                <Input id="dc-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="End date" htmlFor="dc-to">
                <Input id="dc-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </div>
            <Field
              label="Holidays to exclude"
              htmlFor="dc-holidays"
              hint="One per line as YYYY-MM-DD. Text after the date is ignored, so a name can follow it."
              error={holidays.bad.length ? `No valid YYYY-MM-DD date in: ${holidays.bad.slice(0, 3).join('; ')}${holidays.bad.length > 3 ? ` and ${plural(holidays.bad.length - 3, 'more line')}` : ''}` : undefined}
            >
              <TextArea id="dc-holidays" value={holidayText} onChange={(e) => setHolidayText(e.target.value)} rows={4} placeholder={'2025-12-25 Christmas Day\n2025-12-26 Boxing Day'} />
            </Field>
          </div>
          <div className="space-y-3">
            <Output label="Count" copyText={spanRows.map((r) => `${r.label}: ${r.value}`).join('\n')}>
              {spanRows.length ? <KeyValueList items={spanRows} /> : <EmptyState>Pick both dates</EmptyState>}
            </Output>
            <p className="text-xs text-muted">
              Both dates are counted, as in a spreadsheet's NETWORKDAYS. Saturdays and Sundays are weekend days. For the plain number of days, weeks or months between two dates, use{' '}
              <Link to="/days-between-dates" className="text-link hover:underline">
                Days Between Dates
              </Link>
              .
            </p>
            {span?.reversed && <p className="text-xs text-muted">The end date is before the start date, so the range is counted from the end date forwards.</p>}
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
