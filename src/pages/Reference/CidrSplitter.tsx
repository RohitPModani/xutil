import { useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, ClearButton, DownloadButton, EmptyState, Field, Input, Output, Panel, Segmented } from '../../ui';
import { formatIpv4, parseIpv4Cidr, prefixForSubnetCount, splitIpv4, type Ipv4Subnet } from '../../utils/ipAddress';

/* ---- Logic (pure; the maths is in src/utils/ipAddress.ts, checked by scripts/check-inspectors.mjs) */

type Mode = 'prefix' | 'count';

const LIMIT = 1024;

const COLUMNS: { key: keyof Ipv4Subnet; label: string; csv: string }[] = [
  { key: 'cidr', label: 'Subnet', csv: 'cidr' },
  { key: 'network', label: 'Network', csv: 'network' },
  { key: 'broadcast', label: 'Broadcast', csv: 'broadcast' },
  { key: 'firstHost', label: 'First host', csv: 'first_host' },
  { key: 'lastHost', label: 'Last host', csv: 'last_host' },
  { key: 'usable', label: 'Usable hosts', csv: 'usable_hosts' },
];

/** No field holds a comma or a quote, so joining is enough for CSV. */
const toDelimited = (subnets: Ipv4Subnet[], sep: string, header: string[]) =>
  [header.join(sep), ...subnets.map((s) => COLUMNS.map((c) => s[c.key]).join(sep))].join('\n');

function split(blockText: string, mode: Mode, valueText: string) {
  const block = parseIpv4Cidr(blockText);
  const value = valueText.trim().replace(/^\//, '');
  if (!/^\d{1,10}$/.test(value)) throw new Error(mode === 'prefix' ? 'Enter the new prefix length, for example 20.' : 'Enter how many subnets you need, for example 6.');
  const wanted = Number(value);
  const newPrefix = mode === 'prefix' ? wanted : prefixForSubnetCount(block.prefix, wanted);
  const { total, subnets } = splitIpv4(block, newPrefix, LIMIT);
  return { block, newPrefix, total, subnets, roundedFrom: mode === 'count' && wanted !== total ? wanted : null };
}

/* ---- Page --------------------------------------------------------------- */

const TH = 'whitespace-nowrap px-3 py-2 font-medium';
const TD = 'whitespace-nowrap px-3 py-1.5 font-mono text-[13px] text-ink';
const num = (n: number) => n.toLocaleString();

export default function CidrSplitter() {
  const [input, setInput] = useState('10.0.0.0/16');
  const [mode, setMode] = useState<Mode>('prefix');
  const [prefixText, setPrefixText] = useState('20');
  const [countText, setCountText] = useState('6');
  const valueText = mode === 'prefix' ? prefixText : countText;

  // Which field an error belongs under: the block is parsed first, on its own.
  const result = useMemo(() => {
    if (!input.trim()) return null;
    try {
      parseIpv4Cidr(input);
    } catch (e) {
      return { blockError: (e as Error).message };
    }
    if (!valueText.trim()) return null;
    try {
      return split(input, mode, valueText);
    } catch (e) {
      return { valueError: (e as Error).message };
    }
  }, [input, mode, valueText]);

  const data = result && 'subnets' in result ? result : null;
  const blockError = result && 'blockError' in result ? result.blockError : '';
  const valueError = result && 'valueError' in result ? result.valueError : '';
  const each = data?.subnets[0];

  return (
    <ToolPage id="cidr_splitter">
      <Panel title="Split a block" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="IPv4 block" htmlFor="cidr-split-block" hint="An address and prefix length. IPv6 is not supported." error={blockError || undefined}>
            <Input id="cidr-split-block" value={input} onChange={(e) => setInput(e.target.value)} placeholder="10.0.0.0/16" maxLength={18} autoComplete="off" spellCheck={false} autoFocus />
          </Field>
          <Field label="Split by">
            <Segmented
              label="Split by"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'prefix', label: 'Prefix length' },
                { value: 'count', label: 'Number of subnets' },
              ]}
            />
          </Field>
          {mode === 'prefix' ? (
            <Field label="New prefix length" htmlFor="cidr-split-prefix" hint="From the block's own prefix to 32." error={valueError || undefined}>
              <Input id="cidr-split-prefix" inputMode="numeric" value={prefixText} onChange={(e) => setPrefixText(e.target.value)} placeholder="20" maxLength={3} autoComplete="off" />
            </Field>
          ) : (
            <Field label="Subnets needed" htmlFor="cidr-split-count" hint="Rounded up to a power of two: 2, 4, 8, 16 and so on." error={valueError || undefined}>
              <Input id="cidr-split-count" inputMode="numeric" value={countText} onChange={(e) => setCountText(e.target.value)} placeholder="6" maxLength={10} autoComplete="off" />
            </Field>
          )}
        </div>

        {data && !data.block.aligned && (
          <Callout className="mt-4">
            {input.trim()} is an address inside a block, not the start of one. The block it belongs to, {formatIpv4(data.block.network)}/{data.block.prefix}, is split instead.
          </Callout>
        )}
        {data?.roundedFrom != null && (
          <Callout className="mt-4">
            {num(data.roundedFrom)} is not a power of two, so the block is split into {num(data.total)} subnets, the next size up.
          </Callout>
        )}

        <Output
          className="mt-4"
          label="Subnets"
          copyText={data ? toDelimited(data.subnets, '\t', COLUMNS.map((c) => c.label)) : ''}
          actions={<DownloadButton content={data ? toDelimited(data.subnets, ',', COLUMNS.map((c) => c.csv)) : ''} fileName="subnets.csv" mime="text/csv" label="CSV" />}
        >
          {data ? (
            <div className="thin-scroll max-h-[32rem] overflow-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    {COLUMNS.map((c) => (
                      <th key={c.key} scope="col" className={`sticky top-0 bg-surface ${TH} ${c.key === 'usable' ? 'text-right' : ''}`}>
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {data.subnets.map((s) => (
                    <tr key={s.cidr}>
                      <th scope="row" className={`${TD} text-left font-semibold`}>{s.cidr}</th>
                      <td className={TD}>{s.network}</td>
                      <td className={TD}>{s.broadcast}</td>
                      <td className={TD}>{s.firstHost}</td>
                      <td className={TD}>{s.lastHost}</td>
                      <td className={`${TD} text-right tabular-nums`}>{num(s.usable)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>{blockError || valueError ? 'Fix the field above to see the subnets' : 'Enter a block and how to split it'}</EmptyState>
          )}
        </Output>
        <p className="mt-1.5 min-h-4 text-xs text-muted" aria-live="polite">
          {data &&
            each &&
            `${num(data.total)} ${data.total === 1 ? 'subnet' : 'subnets'} of /${data.newPrefix}, each with ${num(each.total)} ${each.total === 1 ? 'address' : 'addresses'} (${num(each.usable)} usable).` +
              (data.total > LIMIT ? ` The first ${num(LIMIT)} are listed, and Copy and CSV hold the same ${num(LIMIT)}.` : '')}
        </p>
      </Panel>
    </ToolPage>
  );
}
