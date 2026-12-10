import { useCallback, useEffect, useMemo, useState } from 'react';
import { validate, v4 as uuidv4, v5 as uuidv5 } from 'uuid';
import ToolPage from '../../components/ToolPage';
import { Checkbox, ClearButton, CopyButton, Field, GenerateButton, Input, KeyValueList, Output, Panel, Segmented, Select, Toolbar, ValueBlock } from '../../ui';

// Formats 16 bytes as a canonical 8-4-4-4-12 UUID string.
const formatUuid = (bytes: Uint8Array): string => {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
};

// UUID v7 per RFC 9562: 48-bit big-endian Unix ms timestamp, then 74 random
// bits, with version and variant set in place.
const uuidv7 = (): string => {
  const bytes = new Uint8Array(16);
  let ts = Date.now();
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  crypto.getRandomValues(bytes.subarray(6));
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuid(bytes);
};

// inspect:start
const VERSIONS: Record<string, string> = {
  1: 'time and node', 2: 'DCE security', 3: 'name, MD5', 4: 'random', 5: 'name, SHA-1', 6: 'time-ordered, node', 7: 'time-ordered, random', 8: 'custom',
};

/** Version, variant and (for 1, 6 and 7) creation time of a UUID in any common spelling; null when it is not one. */
function inspectUuid(text: string): { id: string; version: string; variant: string; time: Date | null } | null {
  const h = text.trim().replace(/^urn:uuid:/i, '').replace(/[{}-]/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(h)) return null;
  const id = h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  if (/^0+$/.test(h)) return { id, version: 'Nil UUID, all zeros', variant: '', time: null };
  if (/^f+$/.test(h)) return { id, version: 'Max UUID, all ones', variant: '', time: null };
  const top = parseInt(h[16], 16);
  const variant = top < 8 ? 'NCS (reserved)' : top < 12 ? 'RFC 9562' : top < 14 ? 'Microsoft (reserved)' : 'Reserved';
  const v = h[12];
  // Versions 1 and 6 count 100 ns ticks from 15 October 1582.
  const ticks = v === '1' ? h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8) : v === '6' ? h.slice(0, 12) + h.slice(13, 16) : '';
  const ms = variant !== 'RFC 9562' ? null : v === '7' ? parseInt(h.slice(0, 12), 16) : ticks ? Number(BigInt(`0x${ticks}`) / 10_000n) - 12_219_292_800_000 : null;
  const time = ms === null ? null : new Date(ms);
  return { id, version: VERSIONS[v] ? `${v} (${VERSIONS[v]})` : 'Unknown', variant, time: time && !Number.isNaN(time.getTime()) ? time : null };
}
// inspect:end

// The namespaces RFC 9562 defines, by name.
const NAMESPACES = [
  { value: '6ba7b810-9dad-11d1-80b4-00c04fd430c8', label: 'DNS' },
  { value: '6ba7b811-9dad-11d1-80b4-00c04fd430c8', label: 'URL' },
  { value: '6ba7b812-9dad-11d1-80b4-00c04fd430c8', label: 'OID' },
  { value: '6ba7b814-9dad-11d1-80b4-00c04fd430c8', label: 'X.500 DN' },
  { value: '', label: 'Your own UUID' },
];

type Version = 'v4' | 'v7';

const make = (v: Version) => (v === 'v4' ? uuidv4() : uuidv7());

export default function GuidGenerator() {
  const [version, setVersion] = useState<Version>('v4');
  const [count, setCount] = useState('5');
  const [upper, setUpper] = useState(false);
  const [braces, setBraces] = useState(false);
  const [single, setSingle] = useState('');
  const [bulk, setBulk] = useState<string[]>([]);

  const [namespace, setNamespace] = useState(NAMESPACES[0].value);
  const [ownNamespace, setOwnNamespace] = useState('');
  const [name, setName] = useState('');
  const ns = namespace || ownNamespace.trim();
  const named = name && validate(ns) ? uuidv5(name, ns) : '';

  const [lookup, setLookup] = useState('');
  const found = useMemo(() => (lookup.trim() ? inspectUuid(lookup) : undefined), [lookup]);
  const facts = found
    ? [
        { label: 'UUID', value: found.id },
        { label: 'Version', value: found.version, mono: false },
        ...(found.variant ? [{ label: 'Variant', value: found.variant, mono: false }] : []),
        ...(found.time ? [{ label: 'Created', value: found.time.toISOString() }] : []),
      ]
    : [];

  const n = Math.min(1000, Math.max(1, Math.floor(Number(count)) || 1));

  const style = useCallback(
    (id: string) => {
      let s = upper ? id.toUpperCase() : id;
      if (braces) s = `{${s}}`;
      return s;
    },
    [upper, braces]
  );

  const newSingle = useCallback(() => setSingle(make(version)), [version]);
  const newBulk = useCallback(() => setBulk(Array.from({ length: n }, () => make(version))), [version, n]);

  // A fresh value on load and when the version changes; the bulk list also
  // follows the count, without touching the headline value.
  useEffect(newSingle, [newSingle]);
  useEffect(newBulk, [newBulk]);

  const bulkText = bulk.map(style).join('\n');

  return (
    <ToolPage id="guid">
      <Panel
        title="Generate"
        actions={
          <Segmented
            size="sm"
            label="UUID version"
            value={version}
            onChange={setVersion}
            options={[
              { value: 'v4', label: 'v4 random' },
              { value: 'v7', label: 'v7 time-ordered' },
            ]}
          />
        }
      >
        <ValueBlock
          value={single ? style(single) : ''}
          actions={
            <>
              <CopyButton text={style(single)} size="md" variant="primary" />
              <GenerateButton
                variant="secondary"
                label="New"
                onClick={() => {
                  newSingle();
                  newBulk();
                }}
              />
            </>
          }
        />

        <Toolbar className="mt-4 gap-x-5">
          <Checkbox label="Uppercase" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
          <Checkbox label="Braces" checked={braces} onChange={(e) => setBraces(e.target.checked)} />
        </Toolbar>
      </Panel>

      <Panel title="Bulk">
        <div className="grid gap-4 md:grid-cols-[12rem_1fr]">
          <Field label="How many" htmlFor="guid-count" hint="1 to 1000">
            <Input
              id="guid-count"
              type="number"
              min={1}
              max={1000}
              step={1}
              inputMode="numeric"
              value={count}
              onChange={(e) => setCount(e.target.value)}
              onBlur={() => setCount(String(n))}
            />
          </Field>
          <Output label={`${bulk.length} UUIDs`} value={bulkText} rows={10} fileName={`uuids-${version}.txt`} />
        </div>
      </Panel>

      <Panel title="From a name (v5)">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-4">
            <Field label="Namespace" htmlFor="guid-ns">
              <Select id="guid-ns" value={namespace} onChange={(e) => setNamespace(e.target.value)}>
                {NAMESPACES.map((o) => (
                  <option key={o.label} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            {!namespace && (
              <Field label="Namespace UUID" htmlFor="guid-own-ns" error={ownNamespace.trim() && !validate(ns) ? 'Enter a UUID with its hyphens, such as 6ba7b810-9dad-11d1-80b4-00c04fd430c8.' : undefined}>
                <Input id="guid-own-ns" value={ownNamespace} onChange={(e) => setOwnNamespace(e.target.value)} placeholder="6ba7b810-9dad-11d1-80b4-00c04fd430c8" />
              </Field>
            )}
            <Field label="Name" htmlFor="guid-name" hint="The same namespace and name always give the same UUID.">
              <Input id="guid-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="www.example.com" />
            </Field>
          </div>
          <Output label="UUID v5" value={named && style(named)} rows={2} placeholder="Type a name to see its UUID" />
        </div>
      </Panel>

      <Panel title="Inspect" actions={<ClearButton onClick={() => setLookup('')} disabled={!lookup} />}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="UUID" htmlFor="guid-lookup" hint="With or without hyphens, braces or urn:uuid:." error={found === null ? 'Not a UUID: it needs 32 hexadecimal digits.' : undefined}>
            <Input id="guid-lookup" value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="017f22e2-79b0-7cc3-98c4-dc0c0c07398f" />
          </Field>
          <Output label="Details" copyText={facts.map((f) => `${f.label}: ${f.value}`).join('\n')} placeholder="Paste a UUID to see its version and time">
            {facts.length > 0 ? <KeyValueList items={facts} /> : undefined}
          </Output>
        </div>
      </Panel>
    </ToolPage>
  );
}
