import { useCallback, useEffect, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, CopyButton, Field, GenerateButton, Output, Panel, RangeInput, Select, ValueBlock, cn } from '../../ui';
import { getErrorMessage } from '../../utils/errors';

const DIGITS = '0123456789';
const PUNCTUATION = '!@#$%^&*()_+-=[]{}|;:,.<>?';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOOKALIKES = /[0Oo1lI|]/g;
const COUNTS = [1, 5, 10, 25, 50];
const MIN = 8;
const MAX = 128;

interface Sets {
  numbers: boolean;
  special: boolean;
  upper: boolean;
  lower: boolean;
  /** Leave out characters that are easy to misread: 0 O o, 1 l I |. */
  clear: boolean;
}

const poolsOf = (sets: Sets) =>
  [sets.numbers && DIGITS, sets.special && PUNCTUATION, sets.lower && LOWER, sets.upper && UPPER].filter((p): p is string => Boolean(p)).map((p) => (sets.clear ? p.replace(LOOKALIKES, '') : p));

// Uniform integer in [0, max) by rejection sampling; `random % max` would
// bias the pool and the shuffle.
function randomInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}

function generatePassword(length: number, sets: Sets): string {
  const pools = poolsOf(sets);
  if (pools.length === 0) throw new Error('Pick at least one character set.');

  const all = pools.join('');
  // One guaranteed character from each chosen set, then fill and shuffle.
  const chars = pools.map((p) => p[randomInt(p.length)]);
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

type Strength = { label: string; level: 1 | 2 | 3 | 4; bits: number };

// Entropy of a uniformly random password: length · log2(pool size).
function strengthOf(length: number, sets: Sets): Strength {
  const pool = poolsOf(sets).join('').length;
  const bits = Math.round(length * Math.log2(pool));
  if (bits >= 80) return { label: 'Very strong', level: 4, bits };
  if (bits >= 60) return { label: 'Strong', level: 3, bits };
  if (bits >= 40) return { label: 'Medium', level: 2, bits };
  return { label: 'Weak', level: 1, bits };
}

export default function PasswordGenerator() {
  const [length, setLength] = useState(16);
  const [sets, setSets] = useState<Sets>({ numbers: true, special: true, upper: true, lower: true, clear: false });
  const [count, setCount] = useState(1);
  const [passwords, setPasswords] = useState<string[]>([]);
  const [error, setError] = useState('');

  const n = length;

  const regenerate = useCallback(() => {
    try {
      setPasswords(Array.from({ length: count }, () => generatePassword(n, sets)));
      setError('');
    } catch (e) {
      setPasswords([]);
      setError(getErrorMessage(e, 'Could not generate a password.'));
    }
  }, [n, sets, count]);

  // A fresh password on load and whenever an option changes.
  useEffect(regenerate, [regenerate]);

  const password = passwords[0] ?? '';
  const strength = useMemo(() => (password ? strengthOf(password.length, sets) : null), [password, sets]);
  const toggle = (key: keyof Sets) => (e: React.ChangeEvent<HTMLInputElement>) => setSets((s) => ({ ...s, [key]: e.target.checked }));

  return (
    <ToolPage id="password">
      <Panel title="Generate">
        {count === 1 ? (
          <ValueBlock
            value={password}
            actions={
              <>
                <CopyButton text={password} size="md" variant="primary" />
                <GenerateButton variant="secondary" label="New" onClick={regenerate} />
              </>
            }
          />
        ) : (
          <Output
            label={`${count} passwords`}
            value={passwords.join('\n')}
            rows={Math.min(count, 12)}
            wrap={false}
            fileName="passwords.txt"
            actions={<GenerateButton variant="secondary" size="sm" label="New" onClick={regenerate} />}
          />
        )}

        {strength && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Strength</span>
              <span className="text-ink">
                {strength.label} · {strength.bits} bits
              </span>
            </div>
            <div
              className="mt-1 h-1.5 w-full rounded-full bg-surface"
              role="meter"
              aria-label="Password strength"
              aria-valuemin={1}
              aria-valuemax={4}
              aria-valuenow={strength.level}
              aria-valuetext={`${strength.label}, ${strength.bits} bits`}
            >
              <div
                className={cn('h-1.5 rounded-full', strength.level === 1 ? 'bg-danger' : strength.level === 2 ? 'bg-control' : 'bg-success')}
                style={{ width: `${strength.level * 25}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto]">
          <Field label={`Length · ${n}`} htmlFor="pw-length" hint={`${MIN} to ${MAX} characters`}>
            <RangeInput id="pw-length" label="Length" min={MIN} max={MAX} value={length} onChange={setLength} />
          </Field>
          <Field label="How many" htmlFor="pw-count" className="max-w-[8rem] md:order-last">
            <Select id="pw-count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {COUNTS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-xs font-medium text-muted">Character sets</legend>
            <div className="grid grid-cols-2 gap-x-5 gap-y-2">
              <Checkbox label="Lowercase a–z" checked={sets.lower} onChange={toggle('lower')} />
              <Checkbox label="Uppercase A–Z" checked={sets.upper} onChange={toggle('upper')} />
              <Checkbox label="Numbers 0–9" checked={sets.numbers} onChange={toggle('numbers')} />
              <Checkbox label="Symbols !@#$" checked={sets.special} onChange={toggle('special')} />
              <Checkbox label="No look-alikes (0 O o, 1 l I |)" className="col-span-2" checked={sets.clear} onChange={toggle('clear')} />
            </div>
          </fieldset>
        </div>

        {error && (
          <Callout tone="error" className="mt-4">
            {error}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
