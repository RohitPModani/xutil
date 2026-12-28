// Expected values: hand-checked. 4111 1111 1111 1111 passes Luhn; GB82 WEST 1234 5698 7654 32 is the ISO 13616 example IBAN; 11 characters ÷ 4 = 2.75 tokens.
export default {
  'text-redactor': [
    [{}, { 'Replaced in total': 10, 'Email addresses': 1, 'Phone numbers': 1, 'Card numbers': 1, 'IP addresses': 2, Links: 1, IBANs: 1, 'Social security numbers': 1, 'Your words': 2, text: /^Hi \[REDACTED\],\n\nPlease refund \[REDACTED\]\. His email is \[EMAIL\] and his mobile is \[PHONE\]\.\nHe paid with card \[CARD\] from IP \[IP\] \(or \[IP\]\)\.\nBank: \[IBAN\]\. US SSN on file: \[SSN\]\.\nOrder page: \[URL\]$/ }],
    [{ t: 'Mail a.b@example.com, A.B@EXAMPLE.COM or c@example.org. Card 4111 1111 1111 1112, pi 3.14159265, date 2026-12-14 10:15, call (020) 7946 0958 or 01.23.45.67.89, v1 10.0.0.300.', w: '', n: '1' }, { text: 'Mail [EMAIL 1], [EMAIL 1] or [EMAIL 2]. Card 4111 1111 1111 1112, pi 3.14159265, date 2026-12-14 10:15, call [PHONE 1] or [PHONE 2], v1 10.0.0.300.', 'Email addresses': 3, 'Phone numbers': 2, 'Card numbers': 0 }],
    [{ t: 'Ann met annabel at 10.0.0.300 and ::1; iban GB82 WEST 1234 5698 7654 33, card 5500-0000-0000-0004 20.', w: 'ann', m: 'b', p: '' }, { text: '█████ met annabel at 10.0.0.300 and █████; iban GB82 WEST 1234 5698 7654 33, card █████ 20.', 'Your words': 1, 'IP addresses': 1, IBANs: 0, 'Card numbers': 1 }],
    [{ e: '', p: '', c: '', i: '', u: '', b: '', s: '', w: '' }, { error: /Tick at least one/ }],
  ],
  'markdown-to-text': [
    [{}, { text: 'Trip notes\n\nWe leave on Friday and come back late on Sunday. See the route and a map of the coast.\n\nTo pack\n\n- Tent & poles\n- [x] Stove\n\n1. Check *tyres*\n2. Fill water bottles\n\nBring cash.\n\nItem\tCost\nFuel\t40\nFood\t65\n\nnpm run pack\n\nCall Asha on arrival.' }],
    [{ m: 'See [the docs](https://example.com/a) or <https://example.org>. A &amp; B &#169; `x &amp; y`\n\n- one\n  - two ~~gone~~', l: '1' }, { text: 'See the docs (https://example.com/a) or https://example.org. A & B © x &amp; y\n\n- one\n  - two gone' }],
    [{ m: '<!-- note -->\n\n---' }, { error: /Nothing is left/ }],
  ],
  'ai-token-estimator': [
    [{ t: 'hello world' }, { 'Estimated tokens': 3, 'Likely range': '2 to 4', Characters: 11, Words: 2, 'Share of the window': 0.0015, 'Cost as input': 0.000009, 'Cost as output': 0.000045 }],
    [{ t: '你好世界', w: 'x', x: 10, pi: '', po: '' }, (o) => o.rows.length === 5 && o.rows[0][1] === 5 && o.rows[1][1] === '4 to 6' && o.rows[4][1].copy === '50'],
    [{ t: 'a'.repeat(40000), w: '8000' }, { 'Estimated tokens': 10000, tone: 'error' }],
    [{ w: 'x', x: 0 }, { error: /greater than zero/ }],
  ],
};
