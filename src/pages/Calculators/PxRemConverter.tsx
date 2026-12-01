import { useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, CopyButton, Field, Input, KeyValueList, Panel, TwoPane } from '../../ui';
import { formatPlain, positiveError, readNumber, tidy } from '../../utils/numberInput';

/* ---- Logic (pure; exercised by scripts/check-calculators.mjs) ---------- */

type SizeUnit = 'px' | 'rem' | 'em' | 'pt';

// CSS fixes 1in = 96px = 72pt, so a point is 4/3 of a pixel whatever the font size.
const PX_PER_PT = 96 / 72;

const COMMON_PX = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96];

/** One length in every unit. `base` is the font size, in px, that 1rem (and here 1em) stands for. */
function convertSize(value: number, unit: SizeUnit, base: number): Record<SizeUnit, number> {
  if (!(base > 0)) throw new Error('Base font size must be greater than zero.');
  const px = unit === 'px' ? value : unit === 'pt' ? value * PX_PER_PT : value * base;
  return { px: tidy(px), rem: tidy(px / base), em: tidy(px / base), pt: tidy(px / PX_PER_PT) };
}

/* ---- Page -------------------------------------------------------------- */

const FIELDS: { unit: SizeUnit; label: string; hint?: string }[] = [
  { unit: 'px', label: 'Pixels (px)' },
  { unit: 'rem', label: 'REM', hint: 'Relative to the root font size.' },
  { unit: 'em', label: 'EM', hint: 'Relative to the parent font size, taken here to be the base.' },
  { unit: 'pt', label: 'Points (pt)', hint: '1pt is 1/72 inch; 1px is 1/96 inch.' },
];

const DEFAULT_SOURCE = { unit: 'px' as SizeUnit, text: '16' };

export default function PxRemConverter() {
  const [base, setBase] = useState('16');
  // The field typed in last is the source; the other three are worked out from it.
  const [source, setSource] = useState(DEFAULT_SOURCE);

  const baseRead = readNumber(base);
  const baseError = positiveError(baseRead, 'Base font size');
  const baseN = baseRead.n !== null && !baseError ? baseRead.n : null;
  const sourceRead = readNumber(source.text);
  const values = baseN !== null && sourceRead.n !== null ? convertSize(sourceRead.n, source.unit, baseN) : null;

  const textOf = (unit: SizeUnit) => (unit === source.unit ? source.text : values ? formatPlain(values[unit]) : '');
  const pristine = base === '16' && source.unit === DEFAULT_SOURCE.unit && source.text === DEFAULT_SOURCE.text;

  const common = COMMON_PX.map((px) => {
    const row = baseN !== null ? convertSize(px, 'px', baseN) : null;
    const rem = row ? `${formatPlain(row.rem)}rem` : '';
    return { label: `${px}px`, value: row ? `${rem} · ${formatPlain(row.pt)}pt` : '', copy: rem };
  });
  const half = Math.ceil(common.length / 2);

  return (
    <ToolPage id="px_rem">
      <Panel
        title="Convert"
        actions={
          <ClearButton
            label="Reset"
            onClick={() => {
              setBase('16');
              setSource(DEFAULT_SOURCE);
            }}
            disabled={pristine}
          />
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Base font size (px)" htmlFor="pxrem-base" error={baseError || undefined} hint="Browsers default to 16.">
            <Input id="pxrem-base" inputMode="decimal" value={base} onChange={(e) => setBase(e.target.value)} placeholder="16" maxLength={12} autoComplete="off" />
          </Field>
          {FIELDS.map(({ unit, label, hint }) => (
            <Field
              key={unit}
              label={label}
              htmlFor={`pxrem-${unit}`}
              hint={hint}
              error={unit === source.unit ? sourceRead.error || undefined : undefined}
              actions={<CopyButton text={values ? `${formatPlain(values[unit])}${unit}` : ''} label={`Copy ${unit} value`} compact />}
            >
              <Input
                id={`pxrem-${unit}`}
                inputMode="decimal"
                value={textOf(unit)}
                onChange={(e) => setSource({ unit, text: e.target.value })}
                placeholder="0"
                maxLength={24}
                autoComplete="off"
                autoFocus={unit === 'px'}
              />
            </Field>
          ))}
        </div>
      </Panel>

      <Panel title={baseN !== null ? `Common sizes at a ${formatPlain(baseN)}px base` : 'Common sizes'}>
        <TwoPane>
          <KeyValueList className="rounded-md border border-line bg-surface" items={common.slice(0, half)} />
          <KeyValueList className="rounded-md border border-line bg-surface" items={common.slice(half)} />
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
