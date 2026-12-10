import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, Field, Input, Output, Panel, Segmented, TextArea, TwoPane } from '../../ui';
import { formatIpv4, ipv4BlockSize, ipv4RangeToCidrs, parseIpv4, parseIpv4Cidr, parseIpv4Range } from '../../utils/ipAddress';
import { plural } from '../../utils/text';

/* ---- Logic (pure; the maths is in src/utils/ipAddress.ts, checked by scripts/check-inspectors.mjs) */

type Mode = 'pair' | 'list' | 'cidr';

const MAX_LINES = 2000;

interface Converted {
  out: string;
  summary: string;
}

/** Runs `each` on every non-empty line and puts the line number in front of its error. */
function perLine<T>(text: string, each: (line: string) => T): T[] {
  const lines = text.split('\n');
  if (lines.length > MAX_LINES) throw new Error(`That is ${lines.length.toLocaleString()} lines. Paste ${MAX_LINES.toLocaleString()} or fewer at a time.`);
  const many = lines.filter((l) => l.trim()).length > 1;
  return lines.flatMap((line, i) => {
    if (!line.trim()) return [];
    try {
      return [each(line)];
    } catch (e) {
      throw new Error(many ? `Line ${i + 1}: ${(e as Error).message}` : (e as Error).message);
    }
  });
}

const cidrLines = (start: number, end: number) => ipv4RangeToCidrs(start, end).map((b) => `${formatIpv4(b.network)}/${b.prefix}`);

function rangesToCidrs(ranges: { start: number; end: number }[]): Converted {
  const blocks = ranges.flatMap((r) => cidrLines(r.start, r.end));
  const addresses = ranges.reduce((sum, r) => sum + r.end - r.start + 1, 0);
  const from = ranges.length > 1 ? `${plural(ranges.length, 'range')}: ` : '';
  return { out: blocks.join('\n'), summary: `${from}${plural(blocks.length, 'block')} covering ${plural(addresses, 'address', 'addresses')}.` };
}

function cidrsToRanges(text: string): Converted {
  const blocks = perLine(text, parseIpv4Cidr);
  const addresses = blocks.reduce((sum, b) => sum + ipv4BlockSize(b.prefix), 0);
  return {
    out: blocks.map((b) => `${formatIpv4(b.network)} - ${formatIpv4(b.network + ipv4BlockSize(b.prefix) - 1)}`).join('\n'),
    summary: `${plural(blocks.length, 'block')} holding ${plural(addresses, 'address', 'addresses')}.`,
  };
}

/* ---- Page --------------------------------------------------------------- */

const MODES: { value: Mode; label: string }[] = [
  { value: 'pair', label: 'Start and end' },
  { value: 'list', label: 'List of ranges' },
  { value: 'cidr', label: 'CIDR to range' },
];

export default function IpRangeToCidr() {
  const [mode, setMode] = useState<Mode>('pair');
  const [start, setStart] = useState('192.168.0.1');
  const [end, setEnd] = useState('192.168.0.254');
  const [list, setList] = useState('');
  const [cidrs, setCidrs] = useState('');
  const deferredList = useDeferredValue(list);
  const deferredCidrs = useDeferredValue(cidrs);

  const result = useMemo((): { data?: Converted; startError?: string; endError?: string; error?: string } => {
    try {
      if (mode === 'list') return deferredList.trim() ? { data: rangesToCidrs(perLine(deferredList, parseIpv4Range)) } : {};
      if (mode === 'cidr') return deferredCidrs.trim() ? { data: cidrsToRanges(deferredCidrs) } : {};
    } catch (e) {
      return { error: (e as Error).message };
    }

    if (!start.trim()) return {};
    // "a - b" pasted into the first field, with the second left empty.
    if (!end.trim() && /[\s,–—-]/.test(start.trim())) {
      try {
        return { data: rangesToCidrs([parseIpv4Range(start)]) };
      } catch (e) {
        return { startError: (e as Error).message };
      }
    }
    let from: number;
    try {
      from = parseIpv4(start);
    } catch (e) {
      return { startError: (e as Error).message };
    }
    if (!end.trim()) return {};
    try {
      const to = parseIpv4(end);
      if (to < from) return { endError: `The end address is below the start address. Swap them, or use ${formatIpv4(from)} or higher.` };
      return { data: rangesToCidrs([{ start: from, end: to }]) };
    } catch (e) {
      return { endError: (e as Error).message };
    }
  }, [mode, start, end, deferredList, deferredCidrs]);

  const clear = () => {
    setStart('');
    setEnd('');
    setList('');
    setCidrs('');
  };

  return (
    <ToolPage id="ip_range_to_cidr">
      <Panel title="Convert" actions={<ClearButton onClick={clear} disabled={!(start || end || list || cidrs)} />}>
        <Segmented label="Direction" value={mode} onChange={setMode} options={MODES} className="mb-4" />
        <TwoPane>
          {mode === 'pair' ? (
            <div className="min-w-0 space-y-4">
              <Field label="Start address" htmlFor="range-start" hint="Or paste a whole range here, such as 10.0.0.5 - 10.0.0.20." error={result.startError}>
                <Input id="range-start" value={start} onChange={(e) => setStart(e.target.value)} placeholder="192.168.0.1" maxLength={40} autoComplete="off" spellCheck={false} autoFocus />
              </Field>
              <Field label="End address" htmlFor="range-end" hint="The last address in the range, included." error={result.endError}>
                <Input id="range-end" value={end} onChange={(e) => setEnd(e.target.value)} placeholder="192.168.0.254" maxLength={15} autoComplete="off" spellCheck={false} />
              </Field>
            </div>
          ) : mode === 'list' ? (
            <Field label="Ranges, one per line" htmlFor="range-list" hint="Start and end separated by a hyphen, a comma, a space or the word to. A single address is a range of one." error={result.error}>
              <TextArea id="range-list" value={list} onChange={(e) => setList(e.target.value)} sample placeholder={'192.168.0.1 - 192.168.0.254\n10.0.0.0 - 10.0.3.255'} rows={8} autoFocus />
            </Field>
          ) : (
            <Field label="CIDR blocks, one per line" htmlFor="range-cidrs" hint="An address with host bits set, such as 10.0.0.9/24, is read as the block it sits in." error={result.error}>
              <TextArea id="range-cidrs" value={cidrs} onChange={(e) => setCidrs(e.target.value)} sample placeholder={'10.0.0.0/22\n192.168.1.0/24'} rows={8} autoFocus />
            </Field>
          )}
          <div className="min-w-0 space-y-1.5">
            <Output
              label={mode === 'cidr' ? 'First and last address' : 'CIDR blocks'}
              value={result.data?.out ?? ''}
              placeholder={mode === 'cidr' ? 'Ranges appear here' : 'CIDR blocks appear here'}
              rows={8}
              wrap={false}
              fileName={mode === 'cidr' ? 'ranges.txt' : 'cidr-blocks.txt'}
            />
            <p className="min-h-4 text-xs text-muted" aria-live="polite">
              {result.data?.summary}
            </p>
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
