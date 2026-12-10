import { useDeferredValue, useMemo, useState } from 'react';
import { coerce, compare, diff, inc, maxSatisfying, parse, satisfies, validRange, type ReleaseType } from 'semver';
import ToolPage from '../../components/ToolPage';
import { Callout, Checkbox, Field, Input, KeyValueList, Output, Panel, TextArea, TwoPane } from '../../ui';

/* ---- Logic (pure; exercised by scripts/check-dev-generators.mjs) -------- */

interface VersionParts {
  /** The version as node-semver writes it: no leading "v" or "=", no padding. */
  version: string;
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
  build: string;
}

/** The parts of a version, or the nearest valid version to suggest when it does not parse. */
function describeVersion(input: string): { parts: VersionParts | null; suggestion: string } {
  const v = parse(input.trim());
  if (!v) return { parts: null, suggestion: coerce(input)?.version ?? '' };
  return {
    parts: { version: v.version, major: v.major, minor: v.minor, patch: v.patch, prerelease: v.prerelease.join('.'), build: v.build.join('.') },
    suggestion: '',
  };
}

const BUMPS: ReleaseType[] = ['major', 'minor', 'patch', 'prerelease', 'premajor', 'preminor', 'prepatch'];
const PREID_RE = /^[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*$/;

/** What `npm version <bump>` would give. `preid` names the prerelease line, for example "beta". */
function nextVersions(input: string, preid: string): { bump: ReleaseType; version: string }[] {
  const v = parse(input.trim());
  if (!v) return [];
  return BUMPS.map((bump) => ({ bump, version: inc(v.version, bump, undefined, preid || undefined) ?? '' }));
}

interface RangeRow {
  input: string;
  valid: boolean;
  satisfies: boolean;
}

/** The range in comparator form and each version tested against it; null when the range does not parse. */
function testRange(range: string, versions: string[], includePrerelease: boolean): { expanded: string; rows: RangeRow[]; highest: string } | null {
  const options = { includePrerelease };
  const expanded = validRange(range, options);
  if (expanded === null) return null;
  const rows = versions.map((raw) => {
    const v = parse(raw.trim());
    return { input: raw.trim(), valid: Boolean(v), satisfies: v ? satisfies(v, range, options) : false };
  });
  const highest = maxSatisfying(
    rows.filter((r) => r.valid).map((r) => r.input),
    range,
    options
  );
  return { expanded, rows, highest: highest ?? '' };
}

/** -1, 0 or 1 by semver precedence (build metadata is ignored), plus the first part that differs. */
function compareVersions(a: string, b: string): { order: -1 | 0 | 1; difference: string } | null {
  const va = parse(a.trim());
  const vb = parse(b.trim());
  if (!va || !vb) return null;
  return { order: compare(va, vb), difference: diff(va, vb) ?? '' };
}

/* ---- Page --------------------------------------------------------------- */

const invalidVersion = (input: string, suggestion: string) =>
  `"${input.trim()}" is not a valid version. Use MAJOR.MINOR.PATCH with an optional -prerelease and +build${suggestion ? `, for example ${suggestion}` : ', for example 1.2.3'}.`;

export default function SemverCalculator() {
  const [version, setVersion] = useState('1.2.3');
  const [preid, setPreid] = useState('');
  const [range, setRange] = useState('^1.2.3');
  const [list, setList] = useState('1.2.2\n1.2.3\n1.9.0\n2.0.0-rc.1\n2.0.0');
  const [includePrerelease, setIncludePrerelease] = useState(false);
  const [left, setLeft] = useState('1.10.0');
  const [right, setRight] = useState('1.9.3');
  const deferredList = useDeferredValue(list);

  const described = useMemo(() => describeVersion(version), [version]);
  const preidError = preid && !PREID_RE.test(preid) ? 'Use letters, digits and hyphens, with dots between parts, for example beta or rc.' : '';
  const bumps = useMemo(() => (preidError ? [] : nextVersions(version, preid)), [version, preid, preidError]);
  const { parts } = described;

  const tested = useMemo(() => {
    if (!range.trim()) return undefined;
    const versions = deferredList.split('\n').filter((l) => l.trim());
    return testRange(range, versions, includePrerelease);
  }, [range, deferredList, includePrerelease]);

  const cmp = useMemo(() => (left.trim() && right.trim() ? compareVersions(left, right) : undefined), [left, right]);
  const sideError = (value: string) => (value.trim() && !parse(value.trim()) ? invalidVersion(value, coerce(value)?.version ?? '') : '');

  const partItems = parts
    ? [
        { label: 'Version', value: parts.version },
        { label: 'Major', value: String(parts.major) },
        { label: 'Minor', value: String(parts.minor) },
        { label: 'Patch', value: String(parts.patch) },
        { label: 'Prerelease', value: parts.prerelease },
        { label: 'Build metadata', value: parts.build },
      ]
    : [];
  const bumpItems = bumps.map((b) => ({ label: `Next ${b.bump}`, value: b.version }));
  const rowItems = (tested?.rows ?? []).map((r) => ({
    label: r.input,
    value: !r.valid ? 'not a valid version' : r.satisfies ? 'satisfies' : 'does not satisfy',
    copy: r.input,
    mono: false,
  }));
  const matching = tested?.rows.filter((r) => r.satisfies).map((r) => r.input) ?? [];

  return (
    <ToolPage id="semver_calculator">
      <Panel title="Parse and bump">
        <TwoPane>
          <div className="space-y-4">
            <Field label="Version" htmlFor="semver-version" error={version.trim() && !parts ? invalidVersion(version, described.suggestion) : undefined}>
              <Input id="semver-version" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.2.3-beta.1+build.5" autoComplete="off" autoFocus />
            </Field>
            <Field label="Prerelease identifier (optional)" htmlFor="semver-preid" hint="Blank gives 1.2.4-0; beta gives 1.2.4-beta.0." error={preidError || undefined}>
              <Input id="semver-preid" value={preid} onChange={(e) => setPreid(e.target.value.trim())} placeholder="beta" autoComplete="off" />
            </Field>
          </div>
          <div className="space-y-4">
            <Output label="Parts" copyText={partItems.map((i) => `${i.label}: ${i.value}`).join('\n')} placeholder="Enter a version to see its parts">
              {partItems.length > 0 ? <KeyValueList items={partItems} /> : undefined}
            </Output>
            <Output label="Next versions" copyText={bumpItems.map((i) => `${i.label}: ${i.value}`).join('\n')} placeholder="The next major, minor, patch and prerelease appear here">
              {bumpItems.length > 0 ? <KeyValueList items={bumpItems} /> : undefined}
            </Output>
          </div>
        </TwoPane>
      </Panel>

      <Panel title="Test a range">
        <TwoPane>
          <div className="space-y-4">
            <Field
              label="Range"
              htmlFor="semver-range"
              error={tested === null ? 'This range does not parse. Use npm syntax such as ^1.2.3, ~1.2, >=1 <2, 1.x or 1.2.3 - 2.0.0, with || between alternatives.' : undefined}
            >
              <Input id="semver-range" value={range} onChange={(e) => setRange(e.target.value)} placeholder=">=1 <2 || 3.x" autoComplete="off" />
            </Field>
            <Field label="Versions to test" htmlFor="semver-list" hint="One per line.">
              <TextArea id="semver-list" value={list} onChange={(e) => setList(e.target.value)} rows={6} sample placeholder={'1.2.3\n2.0.0'} />
            </Field>
            <Checkbox label="Let prereleases match (includePrerelease)" checked={includePrerelease} onChange={(e) => setIncludePrerelease(e.target.checked)} />
          </div>
          <div className="space-y-4">
            <Output label="Range as comparators" value={tested?.expanded ?? ''} rows={2} placeholder="The expanded range appears here" />
            <Output label={tested ? `${matching.length} of ${tested.rows.length} satisfy the range` : 'Results'} copyText={matching.join('\n')} placeholder="Results appear here">
              {rowItems.length > 0 ? <KeyValueList items={rowItems} /> : undefined}
            </Output>
            {tested && tested.rows.length > 0 && (
              <p className="text-xs text-muted">
                {tested.highest ? `Highest match in the list: ${tested.highest}.` : 'No version in the list satisfies the range.'}
              </p>
            )}
          </div>
        </TwoPane>
      </Panel>

      <Panel title="Compare">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Version A" htmlFor="semver-a" error={sideError(left) || undefined}>
            <Input id="semver-a" value={left} onChange={(e) => setLeft(e.target.value)} placeholder="1.10.0" autoComplete="off" />
          </Field>
          <Field label="Version B" htmlFor="semver-b" error={sideError(right) || undefined}>
            <Input id="semver-b" value={right} onChange={(e) => setRight(e.target.value)} placeholder="1.9.3" autoComplete="off" />
          </Field>
        </div>
        {cmp && (
          <Callout className="mt-4">
            <span className="font-mono">{left.trim()}</span> is {cmp.order === 0 ? 'equal to' : cmp.order > 0 ? 'higher than' : 'lower than'}{' '}
            <span className="font-mono">{right.trim()}</span>
            {cmp.order === 0 ? ' in precedence. Build metadata is ignored when versions are compared.' : `. Difference: ${cmp.difference}.`}
          </Callout>
        )}
      </Panel>
    </ToolPage>
  );
}
