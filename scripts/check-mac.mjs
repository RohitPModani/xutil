import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(readFileSync('src/utils/macAddress.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const { formatMacAddress } = await import('data:text/javascript,' + encodeURIComponent(js));

for (const input of ['aa:bb:cc:dd:ee:ff', 'AA-BB-CC-DD-EE-FF', 'AAbb.ccdd.EeFf', ' aabbccddeeff ']) {
  assert.deepEqual(formatMacAddress(input), {
    forms: [
      ['aa:bb:cc:dd:ee:ff', 'AA:BB:CC:DD:EE:FF'],
      ['aa-bb-cc-dd-ee-ff', 'AA-BB-CC-DD-EE-FF'],
      ['aabb.ccdd.eeff', 'AABB.CCDD.EEFF'],
      ['aabbccddeeff', 'AABBCCDDEEFF'],
    ],
    multicast: false, locallyAdministered: true,
  });
}
for (const [first, multicast, local] of [['00', false, false], ['01', true, false],
  ['02', false, true], ['03', true, true]]) {
  const result = formatMacAddress(first + '1122334455');
  assert.equal(result.multicast, multicast);
  assert.equal(result.locallyAdministered, local);
}
for (const bad of ['', '00:11:22-33:44:55', '0011.2233.445', '00112233445g',
  '00112233445566', '00 11 22 33 44 55', '00:11:22:33:44:5']) {
  assert.throws(() => formatMacAddress(bad), /12 hexadecimal digits/);
}
console.log('MAC address formats and flag bits passed');
