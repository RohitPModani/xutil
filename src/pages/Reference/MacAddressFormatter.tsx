import { useState } from 'react';
import ToolPage from '../../components/ToolPage';
import { ClearButton, EmptyState, Field, Input, KeyValueList, Output, Panel, TwoPane } from '../../ui';
import { formatMacAddress } from '../../utils/macAddress';

// Short enough for KeyValueList's 128 px label column at phone width.
const labels = ['Colon', 'Hyphen', 'Cisco', 'Bare'];

function readAddress(text: string) {
  if (!text.trim()) return null;
  try {
    return { info: formatMacAddress(text), error: undefined };
  } catch (error) {
    return { info: null, error: (error as Error).message };
  }
}

export default function MacAddressFormatter() {
  const [input, setInput] = useState('');
  const result = readAddress(input);
  const info = result?.info;
  const rows = info ? [
    ...info.forms.flatMap(([lower, upper], index) => [
      { label: `${labels[index]}, lower`, value: lower },
      { label: `${labels[index]}, upper`, value: upper },
    ]),
    { label: 'Address type', value: info.multicast ? 'Multicast (group)' : 'Unicast', mono: false },
    { label: 'Administration', value: info.locallyAdministered ? 'Locally administered' : 'Globally administered', mono: false },
  ] : [];

  return (
    <ToolPage id="mac_address_formatter">
      <Panel title="MAC address" actions={<ClearButton onClick={() => setInput('')} disabled={!input} />}>
        <TwoPane>
          <Field label="48-bit MAC address" htmlFor="mac-address" error={result?.error}
            hint="Accepts colon, hyphen, Cisco dotted or bare notation.">
            <Input id="mac-address" value={input} onChange={e => setInput(e.target.value)}
              placeholder="aa:bb:cc:dd:ee:ff" autoComplete="off" spellCheck={false} />
          </Field>
          <Output label="Formatted addresses" copyText={rows.map(row => `${row.label}: ${row.value}`).join('\n')}>
            {rows.length ? <KeyValueList items={rows} /> : <EmptyState>Enter a valid MAC address</EmptyState>}
          </Output>
        </TwoPane>
      </Panel>
    </ToolPage>
  );
}
