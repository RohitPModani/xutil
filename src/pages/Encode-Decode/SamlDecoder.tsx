import { useDeferredValue, useEffect, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, ClearButton, Field, KeyValueList, Output, Panel, Segmented, TextArea, TwoPane, type KeyValueItem } from '../../ui';
import { getErrorMessage } from '../../utils/errors';

// saml:start
/* ---- Just enough XML: tokens for the pretty-printer, a tree for lookups -- */

type TokenKind = 'open' | 'close' | 'self' | 'text' | 'cdata' | 'other';
interface Token {
  kind: TokenKind;
  raw: string;
}

interface XmlNode {
  name: string;
  /** The name without its namespace prefix: `saml:Issuer` → `Issuer`. */
  local: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

function tokenize(xml: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < xml.length) {
    if (xml[i] !== '<') {
      const next = xml.indexOf('<', i);
      const end = next === -1 ? xml.length : next;
      tokens.push({ kind: 'text', raw: xml.slice(i, end) });
      i = end;
      continue;
    }
    const closer = xml.startsWith('<!--', i) ? '-->' : xml.startsWith('<![CDATA[', i) ? ']]>' : xml.startsWith('<?', i) ? '?>' : '';
    let end: number;
    if (closer) {
      const at = xml.indexOf(closer, i);
      end = at === -1 ? -1 : at + closer.length;
    } else {
      // A `>` inside a quoted attribute value does not end the tag.
      let quote = '';
      let j = i + 1;
      for (; j < xml.length; j++) {
        const c = xml[j];
        if (quote) {
          if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
        else if (c === '>') break;
      }
      end = j < xml.length ? j + 1 : -1;
    }
    if (end === -1) throw new Error('Malformed XML: the document ends inside a tag.');
    const raw = xml.slice(i, end);
    const kind: TokenKind = closer === ']]>' ? 'cdata' : closer || raw[1] === '!' ? 'other' : raw[1] === '/' ? 'close' : raw.endsWith('/>') ? 'self' : 'open';
    tokens.push({ kind, raw });
    i = end;
  }
  return tokens;
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unescapeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, ref: string) => {
    if (ref[0] !== '#') return ENTITIES[ref] ?? whole;
    const code = ref[1].toLowerCase() === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

function parseXml(xml: string): XmlNode {
  const doc: XmlNode = { name: '', local: '', attrs: {}, children: [], text: '' };
  const stack = [doc];
  for (const t of tokenize(xml)) {
    const top = stack[stack.length - 1];
    if (t.kind === 'text') top.text += unescapeXml(t.raw);
    else if (t.kind === 'cdata') top.text += t.raw.slice(9, -3);
    else if (t.kind === 'open' || t.kind === 'self') {
      const name = /^<([^\s/>]+)/.exec(t.raw)?.[1] ?? '';
      const attrs: Record<string, string> = {};
      for (const a of t.raw.matchAll(/([^\s=<>/"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unescapeXml(a[2] ?? a[3]);
      const node: XmlNode = { name, local: name.slice(name.indexOf(':') + 1), attrs, children: [], text: '' };
      top.children.push(node);
      if (t.kind === 'open') stack.push(node);
    } else if (t.kind === 'close') {
      const name = t.raw.slice(2, -1).trim();
      if (stack.length < 2 || top.name !== name) throw new Error(`Malformed XML: </${name}> does not close <${top.name || 'anything'}>.`);
      stack.pop();
    }
  }
  if (stack.length > 1) throw new Error(`Malformed XML: <${stack[stack.length - 1].name}> is never closed.`);
  if (doc.children.length !== 1) throw new Error('Malformed XML: expected exactly one root element.');
  return doc.children[0];
}

/** Two-space indentation. Tags are kept verbatim; only whitespace between them changes. */
function formatXml(xml: string): string {
  const tokens = tokenize(xml).filter((t) => t.kind !== 'text' || t.raw.trim());
  const isText = (t?: Token) => t?.kind === 'text' || t?.kind === 'cdata';
  const lines: string[] = [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const pad = '  '.repeat(depth);
    if (t.kind === 'open' && isText(tokens[i + 1]) && tokens[i + 2]?.kind === 'close') {
      lines.push(pad + t.raw + tokens[i + 1].raw.trim() + tokens[i + 2].raw);
      i += 2;
    } else if (t.kind === 'open' && tokens[i + 1]?.kind === 'close') {
      lines.push(pad + t.raw + tokens[i + 1].raw);
      i += 1;
    } else if (t.kind === 'open') {
      lines.push(pad + t.raw);
      depth++;
    } else if (t.kind === 'close') {
      depth = Math.max(0, depth - 1);
      lines.push('  '.repeat(depth) + t.raw);
    } else lines.push(pad + t.raw.trim());
  }
  return lines.join('\n');
}

/** Every descendant with this local name, in document order. */
function findAll(node: XmlNode, local: string, out: XmlNode[] = []): XmlNode[] {
  for (const child of node.children) {
    if (child.local === local) out.push(child);
    findAll(child, local, out);
  }
  return out;
}

/* ---- Transport decoding -------------------------------------------------- */

type Binding = 'Redirect binding (DEFLATE + Base64)' | 'POST binding (Base64)' | 'Plain XML';

interface Transport {
  xml: string;
  binding: Binding;
  /** A `Signature=` query parameter came with the message (redirect binding signs the URL, not the XML). */
  querySigned: boolean;
}

// ponytail: no cap on the inflated size; the 2 MB input limit keeps a pasted deflate bomb to a slow tab at worst.
const MAX_INPUT = 2_000_000;

function rawInflater(): DecompressionStream {
  try {
    return new DecompressionStream('deflate-raw');
  } catch {
    throw new Error('This browser cannot inflate raw DEFLATE (no DecompressionStream "deflate-raw"), so redirect-binding messages cannot be decoded here.');
  }
}

async function decodeTransport(input: string): Promise<Transport> {
  let s = input.trim();
  if (s.length > MAX_INPUT) throw new Error('That is over 2 MB, which is far larger than any SAML message.');
  if (s.startsWith('<')) return { xml: s, binding: 'Plain XML', querySigned: false };

  // A whole redirect URL, a query string, or a form body: take the SAML parameter out of it.
  const param = /(?:^|[?&\s])(?:SAMLRequest|SAMLResponse)=([^&#\s]+)/.exec(s);
  const querySigned = Boolean(param) && /(?:^|[?&])Signature=/.test(s);
  if (param) s = param[1];
  try {
    for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(s); i++) s = decodeURIComponent(s);
  } catch {
    throw new Error('The value contains a broken percent-escape, so it cannot be URL-decoded.');
  }

  const b64 = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!b64 || /[^A-Za-z0-9+/]/.test(b64) || b64.length % 4 === 1) {
    throw new Error('Not valid Base64. Paste the SAMLRequest or SAMLResponse value, the whole redirect URL, or the XML itself.');
  }
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  const asText = new TextDecoder().decode(bytes);
  if (asText.trimStart().startsWith('<')) return { xml: asText, binding: 'POST binding (Base64)', querySigned };
  const inflater = rawInflater();
  let xml = '';
  try {
    xml = await new Response(new Blob([bytes]).stream().pipeThrough(inflater)).text();
  } catch {
    // Reported below.
  }
  if (!xml.trimStart().startsWith('<')) throw new Error('The Base64 decodes, but the result is neither XML nor DEFLATE-compressed XML.');
  return { xml, binding: 'Redirect binding (DEFLATE + Base64)', querySigned };
}

/* ---- What the message says ----------------------------------------------- */

interface Saml {
  /** Root element: Response, AuthnRequest, LogoutRequest… */
  type: string;
  id: string;
  issueInstant: string;
  destination: string;
  inResponseTo: string;
  acsUrl: string;
  issuer: string;
  status: string;
  nameId: string;
  nameIdFormat: string;
  notBefore: string;
  notOnOrAfter: string;
  audiences: string[];
  sessionIndex: string;
  attributes: { name: string; friendlyName: string; values: string[] }[];
  /** Elements that carry an XML signature, e.g. `['Response', 'Assertion']`. */
  signed: string[];
  certificate: string;
  encrypted: boolean;
}

const lastSegment = (urn: string) => urn.slice(urn.lastIndexOf(':') + 1);

function summarise(root: XmlNode): Saml {
  const first = (local: string) => findAll(root, local)[0] as XmlNode | undefined;
  const text = (local: string) => first(local)?.text.trim() ?? '';
  const conditions = first('Conditions');
  const nameId = first('NameID');
  const signed: string[] = [];
  const walk = (n: XmlNode) => {
    if (n.children.some((c) => c.local === 'Signature')) signed.push(n.local);
    n.children.forEach(walk);
  };
  walk(root);
  return {
    type: root.local,
    id: root.attrs.ID ?? '',
    issueInstant: root.attrs.IssueInstant ?? '',
    destination: root.attrs.Destination ?? '',
    inResponseTo: root.attrs.InResponseTo ?? '',
    acsUrl: root.attrs.AssertionConsumerServiceURL ?? '',
    issuer: text('Issuer'),
    status: findAll(root, 'StatusCode')
      .map((n) => lastSegment(n.attrs.Value ?? ''))
      .concat(text('StatusMessage') || [])
      .join(' · '),
    nameId: nameId?.text.trim() ?? '',
    nameIdFormat: lastSegment(nameId?.attrs.Format ?? ''),
    notBefore: conditions?.attrs.NotBefore ?? '',
    notOnOrAfter: conditions?.attrs.NotOnOrAfter ?? '',
    audiences: findAll(root, 'Audience').map((n) => n.text.trim()),
    sessionIndex: first('AuthnStatement')?.attrs.SessionIndex ?? text('SessionIndex'),
    attributes: findAll(root, 'Attribute').map((a) => ({
      name: a.attrs.Name ?? '',
      friendlyName: a.attrs.FriendlyName ?? '',
      values: findAll(a, 'AttributeValue').map((v) => v.text.trim()),
    })),
    signed,
    certificate: text('X509Certificate').replace(/\s+/g, ''),
    encrypted: Boolean(first('EncryptedAssertion')),
  };
}

type Validity = 'none' | 'valid' | 'expired' | 'pending';

/** Where `now` falls in the Conditions window. NotOnOrAfter is exclusive. */
function conditionState(notBefore: string, notOnOrAfter: string, now: number): Validity {
  const start = Date.parse(notBefore);
  const end = Date.parse(notOnOrAfter);
  if (Number.isNaN(start) && Number.isNaN(end)) return 'none';
  if (now >= end) return 'expired';
  if (now < start) return 'pending';
  return 'valid';
}

interface Analysis extends Transport {
  formatted: string;
  saml: Saml;
}

async function analyse(input: string): Promise<Analysis> {
  const transport = await decodeTransport(input);
  const saml = summarise(parseXml(transport.xml));
  return { ...transport, formatted: formatXml(transport.xml), saml };
}
// saml:end

const when = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'long' }).format(t);
};

function summaryRows(a: Analysis): KeyValueItem[] {
  const s = a.saml;
  const all: [string, string][] = [
    ['Message', s.type],
    ['Transport', a.binding],
    ['Issuer', s.issuer],
    ['Destination', s.destination],
    ['ACS URL', s.acsUrl],
    ['Status', s.status],
    ['NameID', s.nameId],
    ['NameID format', s.nameIdFormat],
    ['Audience', s.audiences.join(', ')],
    ['NotBefore', s.notBefore],
    ['NotOnOrAfter', s.notOnOrAfter],
    ['Issue instant', s.issueInstant],
    ['ID', s.id],
    ['In response to', s.inResponseTo],
    ['Session index', s.sessionIndex],
    ['Signing certificate', s.certificate],
  ];
  return all.filter(([, value]) => value).map(([label, value]) => ({ label, value }));
}

type View = 'formatted' | 'original';

export default function SamlDecoder() {
  const [input, setInput] = useState('');
  const [view, setView] = useState<View>('formatted');
  const [result, setResult] = useState<{ data: Analysis | null; error: string }>({ data: null, error: '' });
  const deferred = useDeferredValue(input);

  useEffect(() => {
    if (!deferred.trim()) {
      setResult({ data: null, error: '' });
      return;
    }
    let live = true;
    analyse(deferred)
      .then((data) => live && setResult({ data, error: '' }))
      .catch((e: unknown) => live && setResult({ data: null, error: getErrorMessage(e, 'Could not decode this message.') }));
    return () => {
      live = false;
    };
  }, [deferred]);

  const { data, error } = result;
  const saml = data?.saml;
  const summary = data ? summaryRows(data) : [];
  // Claim names are often long URIs; the row shows the friendly name or the last path segment, Copy gives the full name.
  const attributes = saml?.attributes.map((a) => ({ label: a.friendlyName || a.name.slice(a.name.lastIndexOf('/') + 1), value: a.values.join(', '), name: a.name })) ?? [];
  const state = saml ? conditionState(saml.notBefore, saml.notOnOrAfter, Date.now()) : 'none';
  const signedBy = data ? [...data.saml.signed, ...(data.querySigned ? ['query string'] : [])] : [];

  return (
    <ToolPage id="saml_decoder">
      <Panel title="Decode" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <TwoPane>
          <Field
            label="SAMLRequest or SAMLResponse"
            htmlFor="saml-input"
            hint="The parameter value, a whole redirect URL, or the XML. Decoded locally; the signature is not verified."
            error={error}
          >
            <TextArea
              id="saml-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="PHNhbWxwOlJlc3BvbnNlIHhtbG5zOnNhbWxwPSJ1cm46b2FzaXM6bmFtZXM6dGM6U0FNTDoyLjA6cHJvdG9jb2wiIElEPSJfODZl…"
              rows={14}
              autoFocus
              autoSize={input.length < 200_000}
            />
          </Field>
          <Output
            label="XML"
            value={data ? (view === 'formatted' ? data.formatted : data.xml) : ''}
            placeholder="The decoded XML appears here"
            rows={14}
            wrap={view === 'original'}
            fileName="saml.xml"
            mime="application/xml"
            actions={
              <Segmented
                size="sm"
                label="XML view"
                value={view}
                onChange={setView}
                options={[
                  { value: 'formatted', label: 'Formatted' },
                  { value: 'original', label: 'Original' },
                ]}
              />
            }
          />
        </TwoPane>

        {data && saml && (
          <div className="mt-4 space-y-3">
            {state === 'expired' && <Callout tone="error">The conditions expired {when(saml.notOnOrAfter)}. A service provider would reject this assertion now.</Callout>}
            {state === 'pending' && <Callout tone="info">The conditions are not valid until {when(saml.notBefore)}.</Callout>}
            {state === 'valid' && (
              <Callout tone="success">
                Within its validity window{saml.notOnOrAfter ? `, until ${when(saml.notOnOrAfter)}` : ''}.
              </Callout>
            )}
            {saml.encrypted && <Callout tone="info">The assertion is encrypted (EncryptedAssertion), so its NameID, conditions and attributes cannot be read without the service provider's private key.</Callout>}
            <Callout tone="info">
              {signedBy.length > 0
                ? `Signature present on: ${signedBy.join(', ')}. It is shown, not verified, so nothing here proves who sent this message.`
                : 'This message carries no signature. Nothing here proves who sent it.'}
            </Callout>
            <TwoPane>
              <Output label="Summary" copyText={summary.map((r) => `${r.label}: ${r.value}`).join('\n')}>
                <KeyValueList items={summary} />
              </Output>
              {attributes.length > 0 && (
                <Output label={`Attributes · ${attributes.length}`} copyText={attributes.map((r) => `${r.name}: ${r.value}`).join('\n')}>
                  <KeyValueList items={attributes} />
                </Output>
              )}
            </TwoPane>
          </div>
        )}
      </Panel>
    </ToolPage>
  );
}
