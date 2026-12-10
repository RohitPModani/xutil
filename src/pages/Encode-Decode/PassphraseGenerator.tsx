import { useCallback, useEffect, useState } from 'react';
// Only the word list: the rest of @scure/bip39 (seed derivation, checksums) is not used and not bundled.
import { wordlist } from '@scure/bip39/wordlists/english.js';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, CopyButton, Field, GenerateButton, Input, Output, Panel, RangeInput, Select, Stat, ValueBlock } from '../../ui';

/* ---- Logic (pure; exercised by scripts/check-dev-generators.mjs) -------- */

/** Returns `n` random bytes. The page passes the Web Crypto one; checks pass a fixed stream. */
type RandomBytes = (n: number) => Uint8Array;

interface PassphraseOptions {
  words: number;
  separator: string;
  capitalise: boolean;
  /** Append one random digit after the last word. */
  digit: boolean;
}

/**
 * Uniform integer in [0, max) for max up to 65,536. Two bytes make a 16-bit
 * number; values at or above the largest multiple of `max` are drawn again,
 * because `value % max` alone would favour the low results.
 */
function randomBelow(max: number, random: RandomBytes): number {
  const limit = 65536 - (65536 % max);
  for (;;) {
    const [high, low] = random(2);
    const value = (high << 8) | low;
    if (value < limit) return value % max;
  }
}

function makePassphrase(list: readonly string[], o: PassphraseOptions, random: RandomBytes): string {
  const words = Array.from({ length: o.words }, () => {
    const word = list[randomBelow(list.length, random)];
    return o.capitalise ? word[0].toUpperCase() + word.slice(1) : word;
  });
  return words.join(o.separator) + (o.digit ? randomBelow(10, random) : '');
}

/** Bits of entropy: log2(list size) per word, plus log2(10) for the digit. Capitals and separators are fixed, so they add nothing. */
const passphraseBits = (listSize: number, o: Pick<PassphraseOptions, 'words' | 'digit'>) => o.words * Math.log2(listSize) + (o.digit ? Math.log2(10) : 0);

/* ---- Page --------------------------------------------------------------- */

const cryptoBytes: RandomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

const SEPARATORS = [
  { value: '-', label: 'Hyphen (-)' },
  { value: ' ', label: 'Space' },
  { value: '.', label: 'Full stop (.)' },
  { value: '_', label: 'Underscore (_)' },
  { value: '', label: 'None' },
];

export default function PassphraseGenerator() {
  const [words, setWords] = useState(6);
  const [separator, setSeparator] = useState('-');
  const [capitalise, setCapitalise] = useState(false);
  const [digit, setDigit] = useState(false);
  const [count, setCount] = useState('5');
  const [single, setSingle] = useState('');
  const [bulk, setBulk] = useState<string[]>([]);

  const n = Math.min(100, Math.max(1, Math.floor(Number(count)) || 1));

  const make = useCallback(() => makePassphrase(wordlist, { words, separator, capitalise, digit }, cryptoBytes), [words, separator, capitalise, digit]);
  const newSingle = useCallback(() => setSingle(make()), [make]);
  const newBulk = useCallback(() => setBulk(Array.from({ length: n }, make)), [make, n]);

  // Fresh passphrases on load and whenever an option changes; the bulk list also follows the count.
  useEffect(newSingle, [newSingle]);
  useEffect(newBulk, [newBulk]);

  const bits = passphraseBits(wordlist.length, { words, digit });

  return (
    <ToolPage id="passphrase_generator">
      <Panel title="Generate">
        <ValueBlock
          value={single}
          actions={
            <>
              <CopyButton text={single} size="md" variant="primary" />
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

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label={`Words · ${words}`} htmlFor="passphrase-words" hint="3 to 12 words, 11 bits each.">
            <RangeInput id="passphrase-words" label="Words" min={3} max={12} value={words} onChange={setWords} />
          </Field>
          <Field
            label="Separator"
            htmlFor="passphrase-separator"
            hint={separator === '' && !capitalise ? 'Without a separator or capitals a few word pairs run together (car + pet reads as carpet), which lowers the entropy very slightly.' : undefined}
          >
            <Select id="passphrase-separator" value={separator} onChange={(e) => setSeparator(e.target.value)}>
              {SEPARATORS.map((s) => (
                <option key={s.label} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
          <Checkbox label="Capitalise each word" checked={capitalise} onChange={(e) => setCapitalise(e.target.checked)} />
          <Checkbox label="Append a digit" checked={digit} onChange={(e) => setDigit(e.target.checked)} />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Stat label="Entropy" value={`${Math.round(bits * 10) / 10} bits`} />
          <Stat label="Word list" value={`${wordlist.length.toLocaleString('en-GB')} words`} />
        </div>

        <Callout className="mt-4">
          These are passphrases for logins, password managers and disk encryption. They are not BIP39 wallet seed phrases: the words are picked
          independently and there is no checksum, so do not use them to create or restore a wallet.
        </Callout>
      </Panel>

      <Panel title="Bulk">
        <div className="grid gap-4 md:grid-cols-[12rem_1fr]">
          <Field label="How many" htmlFor="passphrase-count" hint="1 to 100">
            <Input
              id="passphrase-count"
              type="number"
              min={1}
              max={100}
              step={1}
              inputMode="numeric"
              value={count}
              onChange={(e) => setCount(e.target.value)}
              onBlur={() => setCount(String(n))}
            />
          </Field>
          <Output label={`${bulk.length} passphrases`} value={bulk.join('\n')} rows={8} fileName="passphrases.txt" />
        </div>
      </Panel>
    </ToolPage>
  );
}
