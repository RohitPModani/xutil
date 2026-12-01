import { useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, EmptyState, Field, Input, KeyValueList, Output, Panel, Segmented, TwoPane } from '../../ui';
import { formatDisplay, formatPlain, readNumber, tidy } from '../../utils/numberInput';

/* ---- Logic (pure; exercised by scripts/check-calculators.mjs) ---------- */

type PercentMode = 'of' | 'is' | 'change' | 'adjust';

interface PercentAnswer {
  label: string;
  value: number;
  /** The value as a person reads it: "12.5%", "+50%". */
  display: string;
  /** The working, with the numbers filled in. */
  formula: string;
}

/**
 * The four percentage questions. `x` and `y` are the two fields in the order
 * the page shows them:
 *   of      x% of y
 *   is      x is what percent of y
 *   change  percentage change from x to y
 *   adjust  x increased and decreased by y%
 */
function solvePercentage(mode: PercentMode, x: number, y: number, fmt: (n: number) => string = formatDisplay): PercentAnswer[] {
  // A negative operand gets brackets so "10 − (-5)" reads as written.
  const f = (n: number) => (n < 0 ? `(${fmt(n)})` : fmt(n));
  switch (mode) {
    case 'of': {
      const v = tidy((x / 100) * y);
      return [{ label: `${fmt(x)}% of ${fmt(y)}`, value: v, display: fmt(v), formula: `${f(x)} ÷ 100 × ${f(y)} = ${fmt(v)}` }];
    }
    case 'is': {
      if (y === 0) throw new Error('Cannot take a percentage of zero.');
      const v = tidy((x / y) * 100);
      return [{ label: 'Percentage', value: v, display: `${fmt(v)}%`, formula: `${f(x)} ÷ ${f(y)} × 100 = ${fmt(v)}%` }];
    }
    case 'change': {
      if (x === 0) throw new Error('Percentage change from zero is undefined.');
      const diff = tidy(y - x);
      const v = tidy((diff / Math.abs(x)) * 100);
      return [
        {
          label: v > 0 ? 'Increase' : v < 0 ? 'Decrease' : 'Change',
          value: v,
          display: `${v > 0 ? '+' : ''}${fmt(v)}%`,
          formula: `(${f(y)} − ${f(x)}) ÷ ${fmt(Math.abs(x))} × 100 = ${fmt(v)}%`,
        },
        { label: 'Difference', value: diff, display: `${diff > 0 ? '+' : ''}${fmt(diff)}`, formula: `${f(y)} − ${f(x)} = ${fmt(diff)}` },
      ];
    }
    case 'adjust': {
      const up = tidy(x * (1 + y / 100));
      const down = tidy(x * (1 - y / 100));
      return [
        { label: `Increased by ${fmt(y)}%`, value: up, display: fmt(up), formula: `${f(x)} × (1 + ${f(y)} ÷ 100) = ${fmt(up)}` },
        { label: `Decreased by ${fmt(y)}%`, value: down, display: fmt(down), formula: `${f(x)} × (1 − ${f(y)} ÷ 100) = ${fmt(down)}` },
      ];
    }
  }
}

/* ---- Page -------------------------------------------------------------- */

const MODES: { value: PercentMode; label: string; x: string; y: string; question: string }[] = [
  { value: 'of', label: 'X% of Y', x: 'Percentage (X)', y: 'Of (Y)', question: 'What is X% of Y?' },
  { value: 'is', label: 'X is what % of Y', x: 'Value (X)', y: 'Out of (Y)', question: 'X is what percent of Y?' },
  { value: 'change', label: '% change', x: 'From (X)', y: 'To (Y)', question: 'What is the percentage change from X to Y?' },
  { value: 'adjust', label: 'Increase / decrease', x: 'Value (X)', y: 'Percentage (Y)', question: 'What is X increased or decreased by Y%?' },
];

export default function PercentageCalculator() {
  const [mode, setMode] = useState<PercentMode>('of');
  const [x, setX] = useState('15');
  const [y, setY] = useState('200');

  const m = MODES.find((o) => o.value === mode) ?? MODES[0];
  const xRead = readNumber(x);
  const yRead = readNumber(y);

  let answers: PercentAnswer[] = [];
  let mathError = '';
  if (xRead.n !== null && yRead.n !== null) {
    try {
      answers = solvePercentage(mode, xRead.n, yRead.n);
    } catch (e) {
      mathError = (e as Error).message;
    }
  }
  // The only way the sum fails is a zero divisor: Y in "is", X in "change".
  const xError = xRead.error || (mode === 'change' ? mathError : '');
  const yError = yRead.error || (mode === 'is' ? mathError : '');

  const rows = answers.map((a) => ({ label: a.label, value: a.display, copy: formatPlain(a.value) }));
  const formula = answers.map((a) => a.formula).join('\n');

  return (
    <ToolPage id="percentage">
      <Panel
        title="Calculate"
        actions={
          <ClearButton
            onClick={() => {
              setX('');
              setY('');
            }}
            disabled={!x && !y}
          />
        }
      >
        <Segmented label="Question" value={mode} onChange={setMode} options={MODES.map(({ value, label }) => ({ value, label }))} />
        <p className="mt-3 text-sm text-muted">{m.question}</p>
        <TwoPane className="mt-3">
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <Field label={m.x} htmlFor="pct-x" error={xError || undefined}>
              <Input id="pct-x" inputMode="decimal" value={x} onChange={(e) => setX(e.target.value)} placeholder="15" maxLength={24} autoComplete="off" autoFocus />
            </Field>
            <Field label={m.y} htmlFor="pct-y" error={yError || undefined}>
              <Input id="pct-y" inputMode="decimal" value={y} onChange={(e) => setY(e.target.value)} placeholder="200" maxLength={24} autoComplete="off" />
            </Field>
          </div>
          <div className="space-y-3">
            <Output label="Result" copyText={rows.map((r) => r.copy).join('\n')}>
              {/* Tall enough for two rows, so switching question or clearing a field does not move the formula. */}
              <div className="flex min-h-[5.125rem] flex-col justify-center">
                {rows.length > 0 ? <KeyValueList items={rows} /> : <EmptyState>{xError || yError ? 'Fix the values to see the result' : 'Enter both values'}</EmptyState>}
              </div>
            </Output>
            <Output label="Formula" value={formula} rows={2} placeholder="The working appears here" />
          </div>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
