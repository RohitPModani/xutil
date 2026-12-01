import { useEffect, useMemo, useState } from 'react';
import Bowser from 'bowser';
import ToolPage from '../../components/ToolPage';
import { Button, Callout, ClearButton, EmptyState, Field, KeyValueList, Output, Panel, Select, TextArea, TwoPane, type KeyValueItem } from '../../ui';

/* ---- Parsing ----------------------------------------------------------- */

interface UaSample {
  label: string;
  ua: string;
}

/** Strings in the shape current browsers send: versions are reduced and the platform part is frozen. */
const UA_SAMPLES: UaSample[] = [
  { label: 'Chrome on Windows', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' },
  { label: 'Chrome on Android', ua: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
  { label: 'Edge on Windows', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0' },
  { label: 'Safari on iPhone', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' },
  { label: 'Safari on iPad', ua: 'Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Mobile/15E148 Safari/604.1' },
  { label: 'Safari on a Mac', ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15' },
  { label: 'Firefox on Linux', ua: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0' },
  { label: 'Firefox on Windows', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0' },
  { label: 'Googlebot', ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
  { label: 'Googlebot smartphone', ua: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
];

interface ParsedUa {
  browser: string;
  browserVersion: string;
  engine: string;
  engineVersion: string;
  os: string;
  /** Version with the release name where bowser knows one: "10.15.7 (Catalina)". */
  osVersion: string;
  /** desktop, mobile, tablet, tv or bot. */
  platform: string;
  vendor: string;
  model: string;
}

const EMPTY: Bowser.Parser.ParsedResult = { browser: {}, os: {}, platform: {}, engine: {} };

/** What bowser can tell from the string. Null for an empty string; unknown parts come back empty. */
function parseUserAgent(ua: string): ParsedUa | null {
  const text = ua.trim();
  if (!text) return null;
  let r = EMPTY;
  try {
    r = Bowser.parse(text);
  } catch {
    // bowser throws on input it cannot read at all; report it as unrecognised.
  }
  return {
    browser: r.browser.name ?? '',
    browserVersion: r.browser.version ?? '',
    engine: r.engine.name ?? '',
    engineVersion: r.engine.version ?? '',
    os: r.os.name ?? '',
    osVersion: [r.os.version, r.os.versionName && `(${r.os.versionName})`].filter(Boolean).join(' '),
    platform: r.platform.type ?? '',
    vendor: r.platform.vendor ?? '',
    model: r.platform.model ?? '',
  };
}

const recognised = (p: ParsedUa) => Boolean(p.browser || p.os || p.platform);

function parsedRows(p: ParsedUa): KeyValueItem[] {
  return [
    { label: 'Browser', value: p.browser, mono: false },
    { label: 'Browser version', value: p.browserVersion },
    { label: 'Engine', value: p.engine, mono: false },
    { label: 'Engine version', value: p.engineVersion },
    { label: 'Operating system', value: p.os, mono: false },
    { label: 'OS version', value: p.osVersion },
    { label: 'Platform type', value: p.platform, mono: false },
    { label: 'Device vendor', value: p.vendor, mono: false },
    { label: 'Device model', value: p.model, mono: false },
  ];
}

/* ---- Client hints ------------------------------------------------------ */

interface UaBrand {
  brand: string;
  version: string;
}

/** `navigator.userAgentData`, which TypeScript's DOM types do not include yet. */
interface UaData {
  brands?: UaBrand[];
  mobile?: boolean;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
}

const getUaData = () => (navigator as Navigator & { userAgentData?: UaData }).userAgentData;

const HIGH_ENTROPY_HINTS = ['architecture', 'bitness', 'model', 'platformVersion', 'fullVersionList'];

const brandList = (brands: unknown) =>
  Array.isArray(brands) ? (brands as UaBrand[]).map((b) => `${b.brand} ${b.version}`).join(', ') : '';

/** Low-entropy hints are always there; the detailed ones arrive from `getHighEntropyValues`. */
function hintRows(data: UaData, detail: Record<string, unknown> | null): KeyValueItem[] {
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  return [
    { label: 'Brands', value: brandList(data.brands), mono: false },
    { label: 'Mobile', value: typeof data.mobile === 'boolean' ? String(data.mobile) : '' },
    { label: 'Platform', value: data.platform ?? '', mono: false },
    { label: 'Platform version', value: text(detail?.platformVersion) },
    { label: 'Architecture', value: text(detail?.architecture) },
    { label: 'Bitness', value: text(detail?.bitness) },
    { label: 'Model', value: text(detail?.model), mono: false },
    { label: 'Full version list', value: brandList(detail?.fullVersionList), mono: false },
  ];
}

const asText = (items: KeyValueItem[]) => items.map((i) => `${i.label}: ${i.value}`).join('\n');

export default function UserAgentParser() {
  const own = navigator.userAgent;
  const uaData = getUaData();
  const [input, setInput] = useState(own);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);

  // Reads values the browser already holds; nothing is requested over the network.
  useEffect(() => {
    let live = true;
    getUaData()?.getHighEntropyValues?.(HIGH_ENTROPY_HINTS).then(
      (values) => live && setDetail(values),
      () => undefined
    );
    return () => {
      live = false;
    };
  }, []);

  const parsed = useMemo(() => parseUserAgent(input), [input]);
  const rows = parsed ? parsedRows(parsed) : [];
  const hints = uaData ? hintRows(uaData, detail) : [];

  return (
    <ToolPage id="user_agent">
      <Panel
        title="Parse"
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => setInput(own)} disabled={input === own}>
              Use mine
            </Button>
            <ClearButton onClick={() => setInput('')} disabled={!input} />
          </>
        }
      >
        <Field label="User-agent string" htmlFor="ua-input" hint="Starts with the string this browser sends. Paste any other, or load a sample.">
          <TextArea
            id="ua-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={3}
            placeholder="Mozilla/5.0 (…)"
            autoFocus
          />
        </Field>
        <Field label="Samples" htmlFor="ua-sample" className="mt-3 sm:max-w-xs">
          <Select id="ua-sample" value="" onChange={(e) => e.target.value && setInput(e.target.value)}>
            <option value="">Load a sample…</option>
            {UA_SAMPLES.map((s) => (
              <option key={s.label} value={s.ua}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>

        <TwoPane className="mt-4">
          <Output label="Parsed from the string" copyText={asText(rows)}>
            {parsed && recognised(parsed) ? (
              <KeyValueList items={rows} />
            ) : (
              <EmptyState>{parsed ? 'Nothing recognised in this string' : 'Enter a user-agent string'}</EmptyState>
            )}
          </Output>
          <Output label="Client hints from this browser" copyText={asText(hints)}>
            {uaData ? (
              <KeyValueList items={hints} />
            ) : (
              <EmptyState>This browser does not expose navigator.userAgentData, so there are no client hints to show.</EmptyState>
            )}
          </Output>
        </TwoPane>
      </Panel>

      <Callout>
        A user-agent string is a claim, not a measurement. Current browsers freeze or reduce it: Chrome reports the major version only, Windows 11
        still says <code>Windows NT 10.0</code>, a Mac stays at version 10.15 whatever it runs, and Chrome on Android gives the model as{' '}
        <code>K</code>. Any client can also send whatever string it likes, so a string that says Googlebot is not proof of Googlebot. Client hints
        describe this browser only and do not change when you paste another string.
      </Callout>
    </ToolPage>
  );
}
