import { useCallback, useEffect, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { CopyButton, Field, GenerateButton, Input, Output, Panel, RangeInput, Select, Stat, ValueBlock } from '../../ui';

/* ---- Logic (pure; exercised by scripts/check-dev-generators.mjs) -------- */

/** Returns `n` random bytes. The page passes the Web Crypto one; checks pass a fixed stream. */
type RandomBytes = (n: number) => Uint8Array;

const NANOID_ALPHABETS = {
  url: { label: 'URL-safe (A–Z a–z 0–9 _ -)', chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-' },
  nolookalikes: { label: 'No look-alikes', chars: '346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz' },
  lowercase: { label: 'Lowercase (a–z 0–9)', chars: '0123456789abcdefghijklmnopqrstuvwxyz' },
  hex: { label: 'Hex (0–9 a–f)', chars: '0123456789abcdef' },
  numbers: { label: 'Numbers (0–9)', chars: '0123456789' },
} as const;

type Preset = keyof typeof NANOID_ALPHABETS | 'custom';

/** A sentence saying what to change in the alphabet, or '' when it can be used. */
function alphabetError(alphabet: string): string {
  const symbols = Array.from(alphabet);
  if (symbols.some((s) => /\s/.test(s))) return 'Remove the spaces and line breaks; an ID should not contain whitespace.';
  if (symbols.length < 2) return 'Enter at least two different characters.';
  if (symbols.length > 256) return `Use 256 characters or fewer; this alphabet has ${symbols.length}.`;
  const repeated = symbols.find((s, i) => symbols.indexOf(s) !== i);
  if (repeated) return `Remove the repeated "${repeated}". A character that appears twice would be picked twice as often.`;
  return '';
}

/**
 * A Nano ID of `size` symbols. Each random byte is cut down to the smallest
 * bit mask that covers the alphabet, and values past the end of the alphabet
 * are thrown away rather than wrapped, so every symbol is equally likely
 * (`byte % length` would favour the first few).
 */
function nanoid(size: number, alphabet: string, random: RandomBytes): string {
  const error = alphabetError(alphabet);
  if (error) throw new Error(error);
  const symbols = Array.from(alphabet);
  const mask = (2 << (31 - Math.clz32(symbols.length - 1))) - 1;
  // About 1.6 times the bytes needed on average, so one request usually finishes the ID.
  const step = Math.ceil((1.6 * mask * size) / symbols.length);
  let id = '';
  let made = 0;
  for (;;) {
    for (const byte of random(step)) {
      const symbol = symbols[byte & mask];
      if (symbol === undefined) continue;
      id += symbol;
      if (++made === size) return id;
    }
  }
}

/** Bits of entropy in an ID: size · log2(alphabet length). */
const entropyBits = (size: number, alphabetLength: number) => size * Math.log2(alphabetLength);

/** IDs to generate before the chance of any two matching reaches `p`, by the birthday approximation √(2N·ln(1/(1−p))). */
const idsForCollision = (bits: number, p = 0.01) => Math.sqrt(2 * Math.log(1 / (1 - p))) * 2 ** (bits / 2);

/** 1,234 below a quadrillion, 1.31 × 10^18 above. */
function formatCount(n: number): string {
  if (n < 1e15) return Math.max(1, Math.round(n)).toLocaleString('en-GB');
  const [mantissa, exponent] = n.toExponential(2).split('e+');
  return `${mantissa} × 10^${exponent}`;
}

/* ---- Page --------------------------------------------------------------- */

const cryptoBytes: RandomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

export default function NanoidGenerator() {
  const [size, setSize] = useState(21);
  const [preset, setPreset] = useState<Preset>('url');
  const [custom, setCustom] = useState('');
  const [count, setCount] = useState('5');
  const [single, setSingle] = useState('');
  const [bulk, setBulk] = useState<string[]>([]);

  const alphabet = preset === 'custom' ? custom : NANOID_ALPHABETS[preset].chars;
  const error = alphabetError(alphabet);
  const n = Math.min(1000, Math.max(1, Math.floor(Number(count)) || 1));

  const newSingle = useCallback(() => setSingle(error ? '' : nanoid(size, alphabet, cryptoBytes)), [size, alphabet, error]);
  const newBulk = useCallback(() => setBulk(error ? [] : Array.from({ length: n }, () => nanoid(size, alphabet, cryptoBytes))), [size, alphabet, error, n]);

  // Fresh IDs on load and whenever an option changes; the bulk list also follows the count.
  useEffect(newSingle, [newSingle]);
  useEffect(newBulk, [newBulk]);

  const symbols = Array.from(alphabet).length;
  const bits = error ? 0 : entropyBits(size, symbols);

  return (
    <ToolPage id="nanoid_generator">
      <Panel title="Generate">
        <ValueBlock
          value={single}
          actions={
            <>
              <CopyButton text={single} size="md" variant="primary" />
              <GenerateButton
                variant="secondary"
                label="New"
                disabled={Boolean(error)}
                onClick={() => {
                  newSingle();
                  newBulk();
                }}
              />
            </>
          }
        />

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label={`Length · ${size}`} htmlFor="nanoid-size" hint="1 to 128 characters. Nano ID's default is 21.">
            <RangeInput id="nanoid-size" label="Length" min={1} max={128} value={size} onChange={setSize} />
          </Field>
          <Field label="Alphabet" htmlFor="nanoid-preset">
            <Select id="nanoid-preset" value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
              {Object.entries(NANOID_ALPHABETS).map(([key, a]) => (
                <option key={key} value={key}>
                  {a.label}
                </option>
              ))}
              <option value="custom">Custom</option>
            </Select>
          </Field>
        </div>

        <Field
          className="mt-4"
          label={`Characters · ${symbols}`}
          htmlFor="nanoid-alphabet"
          error={error || undefined}
          hint={preset === 'custom' ? '2 to 256 different characters, each used once.' : 'Choose Custom to edit the characters.'}
        >
          <Input
            id="nanoid-alphabet"
            value={alphabet}
            readOnly={preset !== 'custom'}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="abc123"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>

        {!error && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Stat label="Entropy" value={`${Math.round(bits * 10) / 10} bits`} />
            <Stat label="IDs for a 1% chance of a collision" value={`≈ ${formatCount(idsForCollision(bits))}`} />
          </div>
        )}
      </Panel>

      <Panel title="Bulk">
        <div className="grid gap-4 md:grid-cols-[12rem_1fr]">
          <Field label="How many" htmlFor="nanoid-count" hint="1 to 1000">
            <Input
              id="nanoid-count"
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
          <Output label={`${bulk.length} Nano IDs`} value={bulk.join('\n')} rows={10} fileName="nanoids.txt" />
        </div>
      </Panel>
    </ToolPage>
  );
}
