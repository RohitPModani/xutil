// CRC check values: the catalogue of parametrised CRC algorithms (reveng). Adler-32 and Fletcher-16: the worked examples on Wikipedia.
// ObjectId: the example of the MongoDB manual. The rest was worked out by hand and checked in Node.
const REPAIRED = `{
  "name": "Asha Rao",
  "active": true,
  "tags": [
    "admin",
    "billing"
  ],
  "note": "Call after 5",
  "limit": null,
  "address": {
    "city": "Pune",
    "pin": "411001"
  }
}`;
const CONVERTED = `{
  "compilerOptions": {
    "target": "ES2022",
    "strict": true,
    "maxErrors": 16,
    "ratio": 0.5,
    "offset": 3
  },
  "include": [
    "src",
    "scripts"
  ]
}`;

export default {
  'json-repair': [
    [{}, { text: REPAIRED, 'Kinds of repair': 9 }],
    [{ t: "{'a': 1, 'b': [True, None, NaN,],}", i: '0' }, { text: '{"a":1,"b":[true,null,null]}' }],
    [{ t: '{"a":1}\n{"b":2}', i: '0' }, { text: '[{"a":1},{"b":2}]' }],
    [{ t: '```json\n{"a": [1 2 3], # note\n "b": "x\ny"}\n```', i: '0' }, { text: '{"a":[1,2,3],"b":"x\\ny"}' }],
    [{ t: '{"a": "hel', i: '0' }, { text: '{"a":"hel"}', Repairs: 2 }],
    [{ t: '{"id": 12345678901234567890, "a": [1, 2]}', i: '0' }, { text: '{"id":12345678901234567890,"a":[1,2]}', Repairs: 0, tone: 'success', note: /already valid/ }],
    [{ t: 'hello' }, { error: /No object or list/ }],
    [{ t: '{"a": [1, 2}' }, { error: /line 1, column 12/ }],
  ],
  'json5-to-json-converter': [
    [{}, { text: CONVERTED }],
    [{ t: "{a: 0xFF, b: .5, c: 5., d: +1, e: 'it\\'s', f: 'x\\\ny', g: -1.5e3,}", i: '0' }, { text: '{"a":255,"b":0.5,"c":5,"d":1,"e":"it\'s","f":"xy","g":-1.5e3}' }],
    [{ t: '[1, [2, {"a": null}]] // end', i: '4' }, { text: '[\n    1,\n    [\n        2,\n        {\n            "a": null\n        }\n    ]\n]' }],
    [{ t: '[Infinity, NaN]', n: 'null', i: '0' }, { text: '[null,null]' }],
    [{ t: '[Infinity]' }, { error: /no Infinity/ }],
    [{ t: '{a: 1\n b: 2}' }, { error: /comma or \} at line 2, column 2/ }],
    [{ t: '{"a": True}' }, { error: /True.*line 1, column 7/ }],
    [{ t: '{"a": "x' }, { error: /never closed at line 1, column 7/ }],
  ],
  'crc-calculator': [
    [{}, { Bytes: 9, table: { 0: ['CRC-8', '0xF4', '244'], 1: ['CRC-8/MAXIM', '0xA1', null], 2: ['CRC-16/ARC', '0xBB3D', null], 3: ['CRC-16/MODBUS', '0x4B37', '19255'], 4: ['CRC-16/CCITT-FALSE', '0x29B1', null], 5: ['CRC-16/XMODEM', '0x31C3', null], 6: ['CRC-16/KERMIT', '0x2189', null], 7: ['CRC-32', '0xCBF43926', '3421780262'], 8: ['CRC-32C', '0xE3069283', null], 9: ['Adler-32', '0x091E01DE', null] } }],
    [{ t: 'abcde' }, { table: { 10: ['Fletcher-16', '0xC8F0', '51440'] } }],
    [{ t: 'Wikipedia' }, { table: { 9: ['Adler-32', '0x11E60398', '300286872'] } }],
    [{ m: 'h', t: '31 32 33 34 35 36 37 38 39' }, { Bytes: 9, table: { 7: ['CRC-32', '0xCBF43926', null], 3: ['CRC-16/MODBUS', '0x4B37', null] } }],
    [{ m: 'h', t: 'xyz' }, { error: /not hexadecimal/ }],
  ],
  'objectid-decoder': [
    [{}, { Created: '2012-10-17 21:13:27 UTC', 'ISO 8601': '2012-10-17T21:13:27.000Z', 'Unix seconds': '1350508407', 'Random bytes': 'bcf86cd799', Counter: '4427793 (0x439011)' }],
    [{ id: 'ObjectId("000000010000000000000001")' }, { Created: '1970-01-01 00:00:01 UTC', Counter: '1 (0x000001)' }],
    [{ m: 'g' }, { 'Smallest ObjectId': '6955b9000000000000000000', 'Unix seconds': '1767225600', text: '{ _id: { $gte: ObjectId("6955b9000000000000000000") } }' }],
    [{ m: 'g', d: '2012-10-18 02:43:27+05:30' }, { 'Smallest ObjectId': '507f1f770000000000000000', Moment: '2012-10-17 21:13:27 UTC' }],
    [{ id: '507f1f77bcf86cd79943901' }, { error: /This one has 23/ }],
    [{ id: 'zzzf1f77bcf86cd799439011' }, { error: /only the digits/ }],
    [{ m: 'g', d: 'tomorrow' }, { error: /Enter a date/ }],
  ],
  'endianness-converter': [
    [{}, { Swapped: '78563412', Bytes: 4, 'Original as a number': '305419896', 'Swapped as a number': '2018915346' }],
    [{ h: '11 22 33 44 55 66 77 88', w: '2' }, { Swapped: '2211443366558877' }],
    [{ h: '1122334455667788', w: '4' }, { Swapped: '4433221188776655', 'Original as a number': '1234605616436508552' }],
    [{ h: '0x0100' }, { Swapped: '0001', 'Original as a number': '256', 'Swapped as a number': '1' }],
    [{ h: '123' }, { error: /odd number/ }],
    [{ h: '112233', w: '2' }, { error: /16-bit words/ }],
    [{ h: 'xyz' }, { error: /not hexadecimal/ }],
  ],
  'unicode-normalizer': [
    [{}, { text: 'Caf\u00e9 \ufb01anc\u00e9 \u00c5 \u2460 \uff48\uff49', NFC: '17 code points, 28 bytes', NFD: '20 code points, 31 bytes', NFKC: '18 code points, 21 bytes', NFKD: '21 code points, 24 bytes', count: 2, table: { 0: ['e\u0301', 'U+0065 U+0301', '\u00e9', 'U+00E9'], 1: ['\u212b', 'U+212B', '\u00c5', 'U+00C5'] } }],
    [{ f: 'NFKC' }, { text: 'Caf\u00e9 fianc\u00e9 \u00c5 1 hi', count: 6 }],
    [{ t: '\u00e9', f: 'NFD' }, { text: 'e\u0301', NFC: '1 code points, 2 bytes, the text is already in this form', table: { 0: ['\u00e9', 'U+00E9', 'e\u0301', 'U+0065 U+0301'] } }],
    [{ t: 'abc' }, { text: 'abc', note: /already in this form/ }],
  ],
  'arn-parser': [
    [{}, { Partition: /^aws: the standard/, Service: 'lambda', Region: 'eu-west-1', 'Account ID': '123456789012', 'Resource type': 'function', 'Resource ID': 'resize-images:prod', Resource: 'function:resize-images:prod' }],
    [{ a: 'arn:aws:s3:::my-bucket/photos/2026/*' }, { Service: 's3', Region: /^None/, 'Account ID': /^None/, Bucket: 'my-bucket', 'Object key': 'photos/2026/*', note: /wildcard/ }],
    [{ a: 'arn:aws-us-gov:iam::123456789012:role/service-role/MyRole' }, { Partition: /GovCloud/, Region: /^None/, 'Resource type': 'role', 'Resource ID': 'service-role/MyRole' }],
    [{ a: 'arn:aws-cn:sns:cn-north-1:123456789012:my-topic' }, { Partition: /China/, 'Resource type': /^None/, 'Resource ID': 'my-topic' }],
    [{ a: 'aws:s3:::my-bucket' }, { error: /six parts/ }],
    [{ a: 'arn:aws:s3' }, { error: /six parts/ }],
  ],
};
