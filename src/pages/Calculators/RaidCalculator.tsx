import { useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Field, Input, Panel, Select, Stat } from '../../ui';
import { positiveError, readNumber } from '../../utils/numberInput';
import { plural } from '../../utils/text';

/* ---- Logic (pure; exercised by scripts/check-requested1.mjs) ----------- */

type RaidLevel = 'raid0' | 'raid1' | 'raid5' | 'raid6' | 'raid10' | 'raidz1' | 'raidz2' | 'raidz3';

const RAID_LEVELS: { id: RaidLevel; name: string; min: number }[] = [
  { id: 'raid0', name: 'RAID 0', min: 2 },
  { id: 'raid1', name: 'RAID 1', min: 2 },
  { id: 'raid5', name: 'RAID 5', min: 3 },
  { id: 'raid6', name: 'RAID 6', min: 4 },
  { id: 'raid10', name: 'RAID 10', min: 4 },
  { id: 'raidz1', name: 'RAIDZ1', min: 3 },
  { id: 'raidz2', name: 'RAIDZ2', min: 4 },
  { id: 'raidz3', name: 'RAIDZ3', min: 5 },
];

// Drive makers sell in decimal units; most operating systems report binary ones.
const DISK_UNITS = [
  { value: 'GB', label: 'GB (1000³ bytes)', bytes: 1e9 },
  { value: 'TB', label: 'TB (1000⁴ bytes)', bytes: 1e12 },
  { value: 'GiB', label: 'GiB (1024³ bytes)', bytes: 1024 ** 3 },
  { value: 'TiB', label: 'TiB (1024⁴ bytes)', bytes: 1024 ** 4 },
];

interface RaidResult {
  /** Disks' worth of space that holds data. */
  dataDisks: number;
  usable: number;
  raw: number;
  lost: number;
  efficiency: number;
  /** Failures the array always survives, and the most it can survive if they land well (RAID 10). */
  survives: number;
  survivesAtBest: number;
}

/**
 * Usable space for `disks` equal disks of `diskBytes` each, with the simple
 * formula for each level. Throws when the level needs more disks.
 */
function raidCapacity(level: RaidLevel, disks: number, diskBytes: number): RaidResult {
  const spec = RAID_LEVELS.find((l) => l.id === level);
  if (!spec) throw new Error(`Unknown RAID level: ${level}`);
  if (!Number.isInteger(disks) || disks < spec.min) throw new Error(`${spec.name} needs at least ${spec.min} disks.`);
  if (level === 'raid10' && disks % 2) throw new Error('RAID 10 needs an even number of disks.');

  const parity = { raid5: 1, raid6: 2, raidz1: 1, raidz2: 2, raidz3: 3 } as Record<RaidLevel, number | undefined>;
  let dataDisks: number;
  let survives: number;
  let survivesAtBest: number;
  if (level === 'raid0') [dataDisks, survives, survivesAtBest] = [disks, 0, 0];
  else if (level === 'raid1') [dataDisks, survives, survivesAtBest] = [1, disks - 1, disks - 1];
  else if (level === 'raid10') [dataDisks, survives, survivesAtBest] = [disks / 2, 1, disks / 2];
  else {
    const p = parity[level]!;
    [dataDisks, survives, survivesAtBest] = [disks - p, p, p];
  }
  const raw = disks * diskBytes;
  const usable = dataDisks * diskBytes;
  return { dataDisks, usable, raw, lost: raw - usable, efficiency: usable / raw, survives, survivesAtBest };
}

/* ---- Page -------------------------------------------------------------- */

const two = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const tb = (bytes: number) => `${two(bytes / 1e12)} TB`;
const tib = (bytes: number) => `${two(bytes / 1024 ** 4)} TiB`;
const failures = (r: RaidResult) => (r.survivesAtBest > r.survives ? `${r.survives} (up to ${r.survivesAtBest})` : String(r.survives));
const TH = 'whitespace-nowrap px-3 py-2 text-left font-medium';
const TD = 'whitespace-nowrap px-3 py-1.5 font-mono text-[13px] tabular-nums';

export default function RaidCalculator() {
  const [disksText, setDisksText] = useState('6');
  const [sizeText, setSizeText] = useState('4');
  const [unit, setUnit] = useState('TB');
  const [level, setLevel] = useState<RaidLevel>('raid6');

  const disks = disksText.trim();
  const disksError = !disks ? '' : !/^\d{1,4}$/.test(disks) || Number(disks) < 1 || Number(disks) > 1000 ? 'Enter a whole number of disks from 1 to 1000.' : '';
  const sizeRead = readNumber(sizeText);
  const sizeError = positiveError(sizeRead, 'Disk size');
  const ready = disks && !disksError && sizeRead.n !== null && !sizeError;
  const diskBytes = ready ? sizeRead.n! * DISK_UNITS.find((u) => u.value === unit)!.bytes : 0;

  const rows = RAID_LEVELS.map((l) => {
    try {
      return { level: l, result: ready ? raidCapacity(l.id, Number(disks), diskBytes) : null, error: '' };
    } catch (e) {
      return { level: l, result: null, error: (e as Error).message };
    }
  });
  const chosen = rows.find((r) => r.level.id === level)!;
  const r = chosen.result;

  return (
    <ToolPage id="raid_calc">
      <Panel title="Array">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Number of disks" htmlFor="raid-disks" error={disksError || undefined}>
            <Input id="raid-disks" inputMode="numeric" value={disksText} onChange={(e) => setDisksText(e.target.value)} placeholder="6" maxLength={4} autoComplete="off" autoFocus />
          </Field>
          <Field label="Size of each disk" htmlFor="raid-size" error={sizeError || undefined}>
            <Input id="raid-size" inputMode="decimal" value={sizeText} onChange={(e) => setSizeText(e.target.value)} placeholder="4" maxLength={12} autoComplete="off" />
          </Field>
          <Field label="Unit" htmlFor="raid-unit" hint="Drive labels use TB. Many systems show TiB.">
            <Select id="raid-unit" value={unit} onChange={(e) => setUnit(e.target.value)}>
              {DISK_UNITS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="RAID level" htmlFor="raid-level">
            <Select id="raid-level" value={level} onChange={(e) => setLevel(e.target.value as RaidLevel)}>
              {RAID_LEVELS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Usable" value={r ? tb(r.usable) : '—'} />
          <Stat label="Usable (binary)" value={r ? tib(r.usable) : '—'} />
          <Stat label="Lost to redundancy" value={r ? tb(r.lost) : '—'} />
          <Stat label="Disks that can fail" value={r ? failures(r) : '—'} />
        </div>
        <p className="mt-3 min-h-5 text-sm text-muted" role="status">
          {chosen.error
            ? chosen.error
            : r
              ? `${plural(Number(disks), 'disk')} of ${two(sizeRead.n!)} ${unit} give ${tb(r.raw)} raw; ${chosen.level.name} keeps ${two(r.efficiency * 100)}% of it for data.${r.survivesAtBest > r.survives ? ` RAID 10 survives one failure in each mirror pair, but two in the same pair lose the array.` : ''}`
              : 'Enter the number of disks and their size.'}
        </p>
        {level.startsWith('raidz') && (
          <Callout tone="info" className="mt-3">
            This is the simple formula: disks minus parity. A real ZFS pool has less, because of metadata, allocation padding on RAIDZ, and the slop space ZFS holds back (by default up to 1/32 of
            the pool).
          </Callout>
        )}
      </Panel>

      <Panel title="All levels" bodyClassName="thin-scroll relative overflow-x-auto p-0">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="text-xs text-muted">
              <th scope="col" className={TH}>Level</th>
              <th scope="col" className={TH}>Min disks</th>
              <th scope="col" className={TH}>Usable</th>
              <th scope="col" className={TH}>Binary</th>
              <th scope="col" className={TH}>Efficiency</th>
              <th scope="col" className={TH}>Disks that can fail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {rows.map(({ level: l, result, error }) => (
              <tr key={l.id} className={l.id === level ? 'bg-surface' : undefined}>
                <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-ink">
                  {l.name}
                </th>
                <td className={TD}>{l.min}</td>
                {result ? (
                  <>
                    <td className={TD}>{tb(result.usable)}</td>
                    <td className={TD}>{tib(result.usable)}</td>
                    <td className={TD}>{two(result.efficiency * 100)}%</td>
                    <td className={TD}>{failures(result)}</td>
                  </>
                ) : (
                  <td colSpan={4} className="px-3 py-1.5 text-xs text-muted">
                    {error || '—'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </ToolPage>
  );
}
