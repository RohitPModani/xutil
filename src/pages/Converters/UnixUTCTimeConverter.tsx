import { useEffect, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Button, ClearButton, EmptyState, Field, Input, KeyValueList, Output, Panel, Select, TwoPane } from '../../ui';
import { relativeTime } from '../../utils/relativeTime';

/* ---- Parsing (pure; exercised by scripts/check-time.mjs) --------------- */

// ISO 8601 date, optional time, optional Z / ±HH:mm offset. Nothing else.
const DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;

const DATE_FORMAT_ERROR = 'Use ISO 8601 (2025-05-01T13:57:00Z) or YYYY-MM-DD HH:mm:ss. Add Z or an offset such as +05:30 to set the zone; without one the date is read as UTC.';
const DATE_RANGE_ERROR = 'That date does not exist.';

/**
 * Strict parse: the fields are placed with Date.UTC-style setters and read
 * back, so impossible dates (2025-02-30, 24:00) are rejected instead of
 * rolling over. Returns the error message instead of a Date on failure.
 */
function parseDate(s: string): Date | string {
  const m = DATE_RE.exec(s.trim());
  if (!m) return DATE_FORMAT_ERROR;
  const [y, mo, d, h, mi, sec, frac] = [m[1], m[2], m[3], m[4] ?? '0', m[5] ?? '0', m[6] ?? '0', (m[7] ?? '0').padEnd(3, '0')].map(Number);
  const date = new Date(0);
  date.setUTCFullYear(y, mo - 1, d);
  date.setUTCHours(h, mi, sec, frac);
  const same =
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === mo - 1 &&
    date.getUTCDate() === d &&
    date.getUTCHours() === h &&
    date.getUTCMinutes() === mi &&
    date.getUTCSeconds() === sec;
  if (!same) return DATE_RANGE_ERROR;
  const zone = m[8];
  if (zone && zone.toUpperCase() !== 'Z') {
    const sign = zone[0] === '-' ? -1 : 1;
    const digits = zone.slice(1).replace(':', '');
    const offsetMin = sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2) || 0));
    if (Math.abs(offsetMin) > 14 * 60) return 'Offsets go up to ±14:00.';
    date.setTime(date.getTime() - offsetMin * 60_000);
  }
  return date;
}

const EPOCH_FORMAT_ERROR = 'Enter a whole number: seconds, milliseconds, microseconds or nanoseconds since 1970.';
const EPOCH_RANGE_ERROR = 'That value is outside the range a date can hold.';

/** Unit is guessed from magnitude: 1e11 s is the year 5138, so bigger values must be finer units. */
function parseEpoch(raw: string): { date: Date; unit: string } | string {
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return EPOCH_FORMAT_ERROR;
  const n = Number(raw);
  if (!Number.isFinite(n)) return EPOCH_RANGE_ERROR;
  const abs = Math.abs(n);
  const [unit, ms] =
    abs >= 1e17 ? ['nanoseconds', n / 1e6] : abs >= 1e14 ? ['microseconds', n / 1e3] : abs >= 1e11 ? ['milliseconds', n] : ['seconds', n * 1000];
  const date = new Date(Math.trunc(ms));
  if (Number.isNaN(date.getTime())) return EPOCH_RANGE_ERROR;
  return { date, unit };
}

/** Day of the year and ISO 8601 week, both in UTC. The week belongs to the year that holds its Thursday. */
function calendarOf(d: Date): { day: number; week: string } {
  const DAY = 86_400_000;
  const midnight = Math.floor(d.getTime() / DAY) * DAY;
  const yearStart = (t: number) => {
    const x = new Date(t);
    x.setUTCMonth(0, 1);
    return x.getTime();
  };
  const thursday = midnight + (4 - (new Date(midnight).getUTCDay() || 7)) * DAY;
  const week = Math.floor((thursday - yearStart(thursday)) / DAY / 7) + 1;
  return { day: (midnight - yearStart(midnight)) / DAY + 1, week: `${new Date(thursday).getUTCFullYear()}-W${String(week).padStart(2, '0')}` };
}

/* ---- Page -------------------------------------------------------------- */

const utcFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'long', timeZone: 'UTC' });
const zoneFmt = (timeZone?: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'long', timeZone });

/** Every zone this browser knows, or none in the few that cannot list them. */
const ZONES = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
const isoUtc = (d: Date) => d.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, '');
const nowEpoch = () => String(Math.floor(Date.now() / 1000));

function dateRows(d: Date, zone: string) {
  const { day, week } = calendarOf(d);
  return [
    { label: 'Seconds', value: String(Math.floor(d.getTime() / 1000)) },
    { label: 'Milliseconds', value: String(d.getTime()) },
    { label: 'ISO 8601', value: d.toISOString() },
    { label: 'RFC 2822', value: d.toUTCString().replace('GMT', '+0000') },
    { label: 'UTC', value: utcFmt.format(d), mono: false },
    { label: zone || 'Local', value: zoneFmt(zone || undefined).format(d), mono: false },
    { label: 'Relative', value: relativeTime(d), mono: false },
    { label: 'Day of year', value: String(day) },
    { label: 'ISO week', value: week },
  ];
}

const copyRows = (rows: { label: string; value: string }[]) => rows.map((r) => `${r.label}: ${r.value}`).join('\n');

export default function UnixUTCTimeConverter() {
  const [epoch, setEpoch] = useState(nowEpoch);
  const [zone, setZone] = useState('');
  const [dateText, setDateText] = useState(() => isoUtc(new Date()));

  const fromEpoch = useMemo(() => (epoch.trim() ? parseEpoch(epoch.trim()) : null), [epoch]);
  const fromDate = useMemo(() => (dateText.trim() ? parseDate(dateText) : null), [dateText]);

  const epochInfo = typeof fromEpoch === 'object' ? fromEpoch : null;
  const epochDate = epochInfo?.date ?? null;
  const dateDate = fromDate instanceof Date ? fromDate : null;

  // The "Relative" rows count down while anything is shown.
  const [, setTick] = useState(0);
  const showing = Boolean(epochDate || dateDate);
  useEffect(() => {
    if (!showing) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [showing]);

  const epochRows = epochDate ? dateRows(epochDate, zone) : [];
  const dateRowsOut = dateDate ? dateRows(dateDate, zone) : [];

  return (
    <ToolPage id="unix_utc">
      <Panel
        title="Epoch to date"
        actions={
          <>
            <Button size="sm" onClick={() => setEpoch(nowEpoch())}>
              Now
            </Button>
            <ClearButton onClick={() => setEpoch('')} disabled={!epoch} />
          </>
        }
      >
        <TwoPane>
          <div>
          <Field
            label="Epoch"
            htmlFor="ue-epoch"
            hint={epochInfo ? `Read as ${epochInfo.unit}.` : 'Seconds, milliseconds, microseconds or nanoseconds; the unit is detected from the size.'}
            error={typeof fromEpoch === 'string' ? fromEpoch : undefined}
          >
            <Input
              id="ue-epoch"
              inputMode="numeric"
              value={epoch}
              onChange={(e) => setEpoch(e.target.value)}
              placeholder="1714583820"
              maxLength={24}
              autoFocus
            />
          </Field>
          {ZONES.length > 0 && (
            <Field label="Show in time zone" htmlFor="ue-zone" hint="Used by both panels." className="mt-4">
              <Select id="ue-zone" value={zone} onChange={(e) => setZone(e.target.value)}>
                <option value="">Your local zone</option>
                {ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          </div>
          <Output label="Date" copyText={copyRows(epochRows)}>
            {epochRows.length > 0 ? <KeyValueList items={epochRows} /> : <EmptyState>Enter a timestamp</EmptyState>}
          </Output>
        </TwoPane>
      </Panel>

      <Panel
        title="Date to epoch"
        actions={
          <>
            <Button size="sm" onClick={() => setDateText(isoUtc(new Date()))}>
              Now
            </Button>
            <ClearButton onClick={() => setDateText('')} disabled={!dateText} />
          </>
        }
      >
        <TwoPane>
          <Field
            label="Date"
            htmlFor="ue-date"
            hint="ISO 8601 or YYYY-MM-DD HH:mm:ss. Read as UTC unless it ends in Z or an offset such as +05:30."
            error={typeof fromDate === 'string' ? fromDate : undefined}
          >
            <Input
              id="ue-date"
              value={dateText}
              onChange={(e) => setDateText(e.target.value)}
              placeholder="2025-05-01 13:57:00"
              maxLength={40}
            />
          </Field>
          <Output label="Epoch" copyText={copyRows(dateRowsOut)}>
            {dateRowsOut.length > 0 ? <KeyValueList items={dateRowsOut} /> : <EmptyState>Enter a date</EmptyState>}
          </Output>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
