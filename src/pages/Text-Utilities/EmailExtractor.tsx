import { useDeferredValue, useMemo, useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { Checkbox, ClearButton, Field, Output, Panel, Segmented, Stat, TextArea, Toolbar, TwoPane } from '../../ui';
import { extract, formatGroups, formatList, groupByHost, type Separator } from '../../utils/extractText';
import { plural } from '../../utils/text';

const SEPARATORS: { value: Separator; label: string }[] = [
  { value: 'lines', label: 'One per line' },
  { value: 'commas', label: 'Comma-separated' },
];

export default function EmailExtractor() {
  const [text, setText] = useState('');
  const [dedupe, setDedupe] = useState(true);
  const [sort, setSort] = useState(false);
  const [ips, setIps] = useState(false);
  const [phones, setPhones] = useState(false);
  const [group, setGroup] = useState(false);
  const [separator, setSeparator] = useState<Separator>('lines');
  const deferred = useDeferredValue(text);

  const found = useMemo(() => extract(deferred, { dedupe, sort, ips, phones }), [deferred, dedupe, sort, ips, phones]);
  const groups = useMemo(() => (group ? groupByHost(found.urls, sort) : []), [group, found.urls, sort]);

  const list = (name: string, items: string[], file: string) => ({ name, label: name, count: items.length, value: formatList(items, separator), file });
  const kinds = [
    list('Emails', found.emails, 'emails.txt'),
    group
      ? {
          name: 'URLs',
          label: `URLs in ${groups.length.toLocaleString()} ${groups.length === 1 ? 'domain' : 'domains'}`,
          count: found.urls.length,
          value: formatGroups(groups, separator),
          file: 'urls.txt',
        }
      : list('URLs', found.urls, 'urls.txt'),
    ...(ips ? [list('IPv4 addresses', found.ips, 'ip-addresses.txt')] : []),
    ...(phones ? [list('Phone-like numbers', found.phones, 'phone-numbers.txt')] : []),
  ];

  return (
    <ToolPage id="extract_text">
      <Panel title="Extract" actions={<ClearButton onClick={() => setText('')} disabled={!text} />}>
        <Field label="Text" htmlFor="extract-input" hint="URLs need a scheme (https://, ftp://) or a leading www. to be recognised.">
          <TextArea
            id="extract-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            sample
            placeholder={'Paste an email thread, a log, a web page or a contact list.\nJane <jane@example.com> wrote: see https://example.com/report.'}
            rows={8}
            mono={false}
            autoFocus
            autoSize={text.length < 200_000}
          />
        </Field>

        <Toolbar className="mt-3 gap-x-5">
          <Checkbox label="Remove duplicates" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} />
          <Checkbox label="Sort" checked={sort} onChange={(e) => setSort(e.target.checked)} />
          <Checkbox label="Group URLs by domain" checked={group} onChange={(e) => setGroup(e.target.checked)} />
          <Checkbox label="IPv4 addresses" checked={ips} onChange={(e) => setIps(e.target.checked)} />
          <Checkbox label="Phone-like numbers" checked={phones} onChange={(e) => setPhones(e.target.checked)} />
        </Toolbar>
        <Segmented className="mt-3" label="List format" value={separator} onChange={setSeparator} options={SEPARATORS} size="sm" />

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {kinds.map((k) => (
            <Stat key={k.file} label={k.name} value={k.count.toLocaleString()} />
          ))}
        </div>
        <span className="sr-only" aria-live="polite">
          {deferred ? `${plural(found.emails.length, 'email')}, ${plural(found.urls.length, 'URL')}` : ''}
        </span>

        <TwoPane className="mt-4">
          {kinds.map((k) => (
            <Output key={k.file} label={k.label} value={k.value} rows={8} fileName={k.file} wrap={separator === 'commas'} placeholder={`${k.name} appear here`} />
          ))}
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
