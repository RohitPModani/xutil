import { useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { EmptyState, Field, Input, KeyValueList, Output, Panel, Segmented, Select, TwoPane } from '../../ui';
import { formatDisplay, formatPlain, positiveError, readNumber, tidy } from '../../utils/numberInput';
import { form, noun } from '../../utils/text';

/* ---- Logic (pure; exercised by scripts/check-calculators.mjs) ---------- */

// File sizes are bytes. KB, MB, GB and TB are powers of 1000; KiB, MiB, GiB and TiB are powers of 1024.
const SIZE_UNITS = [
  { value: 'KB', label: 'KB (1000 bytes)', bytes: 1e3 },
  { value: 'MB', label: 'MB (1000² bytes)', bytes: 1e6 },
  { value: 'GB', label: 'GB (1000³ bytes)', bytes: 1e9 },
  { value: 'TB', label: 'TB (1000⁴ bytes)', bytes: 1e12 },
  { value: 'KiB', label: 'KiB (1024 bytes)', bytes: 1024 },
  { value: 'MiB', label: 'MiB (1024² bytes)', bytes: 1024 ** 2 },
  { value: 'GiB', label: 'GiB (1024³ bytes)', bytes: 1024 ** 3 },
  { value: 'TiB', label: 'TiB (1024⁴ bytes)', bytes: 1024 ** 4 },
];

// Connection speeds are bits per second (lower-case b). The /s units are bytes per second: 8 bits each.
const SPEED_UNITS = [
  { value: 'kbps', label: 'kbps (kilobits per second)', bps: 1e3 },
  { value: 'Mbps', label: 'Mbps (megabits per second)', bps: 1e6 },
  { value: 'Gbps', label: 'Gbps (gigabits per second)', bps: 1e9 },
  { value: 'kB/s', label: 'kB/s (kilobytes per second)', bps: 8e3 },
  { value: 'MB/s', label: 'MB/s (megabytes per second)', bps: 8e6 },
];

function sizeInBits(size: number, unit: string): number {
  const u = SIZE_UNITS.find((s) => s.value === unit);
  if (!u) throw new Error(`Unknown size unit: ${unit}`);
  if (!(size > 0)) throw new Error('File size must be greater than zero.');
  const bits = size * u.bytes * 8;
  if (!Number.isFinite(bits)) throw new Error('That file size is too large.');
  return bits;
}

function speedInBps(speed: number, unit: string): number {
  const u = SPEED_UNITS.find((s) => s.value === unit);
  if (!u) throw new Error(`Unknown speed unit: ${unit}`);
  if (!(speed > 0)) throw new Error('Speed must be greater than zero.');
  return speed * u.bps;
}

/** Seconds to move the file at a steady speed, with no protocol overhead. */
const transferSeconds = (size: number, sizeUnit: string, speed: number, speedUnit: string) =>
  sizeInBits(size, sizeUnit) / speedInBps(speed, speedUnit);

/** Bits per second needed to move the file in the given time. */
function requiredBps(size: number, sizeUnit: string, seconds: number): number {
  if (!(seconds > 0)) throw new Error('Time must be greater than zero.');
  return sizeInBits(size, sizeUnit) / seconds;
}

const DURATION_UNITS: [string, number][] = [
  [noun('year'), 365 * 86400],
  [noun('day'), 86400],
  [noun('hour'), 3600],
  [noun('minute'), 60],
  [noun('second'), 1],
];

/**
 * "2 hours 13 minutes 20 seconds". Shows the three largest units, rounded to
 * the smallest of them; a year is 365 days. Under a minute keeps two decimals.
 */
function formatDuration(seconds: number): string {
  if (!(seconds >= 0) || !Number.isFinite(seconds)) return '';
  if (seconds < 59.995) {
    const s = Number(seconds.toFixed(2));
    return s === 0 && seconds > 0 ? 'less than 0.01 seconds' : `${s} ${form(s, 'second')}`;
  }
  const first = DURATION_UNITS.findIndex(([, size]) => seconds >= size);
  const last = Math.min(first + 2, DURATION_UNITS.length - 1);
  let rest = Math.round(seconds / DURATION_UNITS[last][1]) * DURATION_UNITS[last][1];
  const parts: string[] = [];
  // Starting from years lets rounding carry upwards: 59 min 59.6 s becomes 1 hour.
  for (const [name, size] of DURATION_UNITS.slice(0, last + 1)) {
    const n = Math.floor(rest / size);
    rest -= n * size;
    if (n) parts.push(`${n < 1e6 ? n : formatDisplay(n)} ${form(n, name)}`);
  }
  return parts.join(' ');
}

/** A speed with a readable unit: 1e8 → "100 Mbps" in bits, "12.5 MB/s" in bytes. Four significant figures. */
function formatRate(bps: number, per: 'bit' | 'byte'): string {
  const units: [string, number][] =
    per === 'bit'
      ? [['Gbps', 1e9], ['Mbps', 1e6], ['kbps', 1e3], ['bps', 1]]
      : [['GB/s', 8e9], ['MB/s', 8e6], ['kB/s', 8e3], ['B/s', 8]];
  const [name, size] = units.find(([, s]) => bps >= s) ?? units[units.length - 1];
  return `${formatPlain(Number((bps / size).toPrecision(4)))} ${name}`;
}

/* ---- Page -------------------------------------------------------------- */

type Mode = 'time' | 'speed';

export default function DownloadTimeCalculator() {
  const [mode, setMode] = useState<Mode>('time');
  const [size, setSize] = useState('1');
  const [sizeUnit, setSizeUnit] = useState('GB');
  const [speed, setSpeed] = useState('100');
  const [speedUnit, setSpeedUnit] = useState('Mbps');
  const [hms, setHms] = useState({ h: '', m: '10', s: '' });

  const sizeRead = readNumber(size);
  const sizeError = positiveError(sizeRead, 'File size');
  const speedRead = readNumber(speed);
  const speedError = positiveError(speedRead, 'Speed');

  // Hours, minutes and seconds: blank counts as zero, and the total has to be above zero.
  const parts = [readNumber(hms.h), readNumber(hms.m), readNumber(hms.s)];
  const anyTime = parts.some((p) => p.n !== null);
  const total = (parts[0].n ?? 0) * 3600 + (parts[1].n ?? 0) * 60 + (parts[2].n ?? 0);
  const timeError =
    parts.find((p) => p.error)?.error ||
    (parts.some((p) => p.n !== null && p.n < 0) ? 'Time cannot be negative.' : anyTime && total <= 0 ? 'Time must be greater than zero.' : '');

  let rows: { label: string; value: string; copy?: string; mono?: boolean }[] = [];
  let sizeTooLarge = '';
  try {
    if (sizeRead.n !== null && !sizeError) {
      const bits = sizeInBits(sizeRead.n, sizeUnit);
      const bytes = { label: 'File size', value: `${formatDisplay(tidy(bits / 8))} bytes`, copy: formatPlain(tidy(bits / 8)) };
      if (mode === 'time' && speedRead.n !== null && !speedError) {
        const seconds = transferSeconds(sizeRead.n, sizeUnit, speedRead.n, speedUnit);
        const bps = speedInBps(speedRead.n, speedUnit);
        rows = [
          { label: 'Transfer time', value: formatDuration(seconds), mono: false },
          { label: 'In seconds', value: formatDisplay(tidy(seconds)), copy: formatPlain(tidy(seconds)) },
          { label: 'Speed in bits', value: formatRate(bps, 'bit') },
          { label: 'Speed in bytes', value: formatRate(bps, 'byte') },
          bytes,
        ];
      }
      if (mode === 'speed' && anyTime && !timeError) {
        const bps = requiredBps(sizeRead.n, sizeUnit, total);
        rows = [
          { label: 'Speed needed', value: formatRate(bps, 'bit') },
          { label: 'In bytes', value: formatRate(bps, 'byte') },
          { label: 'Bits per second', value: formatDisplay(tidy(bps)), copy: formatPlain(tidy(bps)) },
          { label: 'Transfer time', value: formatDuration(total), mono: false },
          bytes,
        ];
      }
    }
  } catch (e) {
    sizeTooLarge = (e as Error).message;
  }

  const anyError = sizeError || sizeTooLarge || (mode === 'time' ? speedError : timeError);
  const timeField = (key: 'h' | 'm' | 's', label: string) => (
    <Field label={label} htmlFor={`dl-${key}`}>
      <Input id={`dl-${key}`} inputMode="decimal" value={hms[key]} onChange={(e) => setHms({ ...hms, [key]: e.target.value })} placeholder="0" maxLength={12} autoComplete="off" />
    </Field>
  );

  return (
    <ToolPage id="download_time">
      <Panel title="Calculate">
        <Segmented
          label="What to work out"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'time', label: 'Time from speed' },
            { value: 'speed', label: 'Speed from time' },
          ]}
        />
        <TwoPane className="mt-4">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="File size" htmlFor="dl-size" error={sizeError || sizeTooLarge || undefined}>
                <Input id="dl-size" inputMode="decimal" value={size} onChange={(e) => setSize(e.target.value)} placeholder="1" maxLength={24} autoComplete="off" autoFocus />
              </Field>
              <Field label="Size unit" htmlFor="dl-size-unit">
                <Select id="dl-size-unit" value={sizeUnit} onChange={(e) => setSizeUnit(e.target.value)}>
                  {SIZE_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {mode === 'time' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Connection speed" htmlFor="dl-speed" error={speedError || undefined}>
                  <Input id="dl-speed" inputMode="decimal" value={speed} onChange={(e) => setSpeed(e.target.value)} placeholder="100" maxLength={24} autoComplete="off" />
                </Field>
                <Field label="Speed unit" htmlFor="dl-speed-unit">
                  <Select id="dl-speed-unit" value={speedUnit} onChange={(e) => setSpeedUnit(e.target.value)}>
                    {SPEED_UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-3 gap-4">
                  {timeField('h', 'Hours')}
                  {timeField('m', 'Minutes')}
                  {timeField('s', 'Seconds')}
                </div>
                {timeError && (
                  <p className="mt-1.5 text-xs text-danger" role="alert">
                    {timeError}
                  </p>
                )}
              </div>
            )}

            <p className="text-xs text-muted">
              Bits and bytes differ by a factor of eight. Providers quote speeds in megabits per second (Mbps); browsers and download managers show megabytes per second (MB/s). A 100 Mbps line moves
              at most 12.5 MB each second.
            </p>
          </div>

          <Output label={mode === 'time' ? 'Download time' : 'Required speed'} copyText={rows.map((r) => `${r.label}: ${r.copy ?? r.value}`).join('\n')}>
            <div className="flex min-h-[12.75rem] flex-col justify-center">
              {rows.length > 0 ? <KeyValueList items={rows} /> : <EmptyState>{anyError ? 'Fix the values to see the result' : mode === 'time' ? 'Enter a size and a speed' : 'Enter a size and a time'}</EmptyState>}
            </div>
          </Output>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
