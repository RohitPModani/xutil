// Known answers for src/specs/pdfSecure.ts. Each function is sent into the page as text, so it uses only its arguments.
// What a tool writes is read back by programs that did not write it: poppler (`read`), plain pdf-lib (`P.loadPdf`) and pdf.js.
export default {
  'compress-pdf': async ({ run, read, raw, eq, near, fails, make, image, P, specs }) => {
    const { lock } = await import('/src/specs/pdfSecure.ts');
    // Width, height, filter and colours of every picture, and whether it has a mask, as plain pdf-lib finds them.
    const facts = async (f) => (await P.loadPdf(await raw(f))).context.enumerateIndirectObjects().map(([, o]) => String(o.dict ?? '')).filter((t) => /\/Subtype \/Image/.test(t)).map((t) => [Number(/\/Width (\d+)/.exec(t)[1]), Number(/\/Height (\d+)/.exec(t)[1]), /\/Filter (\/\w+)/.exec(t)?.[1], /\/ColorSpace \/(\w+)/.exec(t)?.[1], /\/SMask/.test(t)]);
    const [src] = await specs['compress-pdf'].files.sample();
    eq(await facts(src), [[2400, 1600, '/DCTDecode', 'DeviceRGB', false]], 'the sample holds one large JPEG');
    const before = await read(src);
    let r = await run({}, [src]);
    let out = r.files[0];
    let after = await read(out);
    eq([out.name, out.blob.size < src.size * 0.5], ['report-with-photo-compressed.pdf', true], `medium at least halves the sample (${src.size} to ${out.blob.size})`);
    eq(await facts(out), [[1600, 1067, '/DCTDecode', 'DeviceRGB', false]], 'the picture is 1600 pixels on its long side');
    eq([after.length, after.map((p) => p.text)], [2, before.map((p) => p.text)], 'same pages and text');
    eq([after[0].text.startsWith('Quarterly Report Sales went up in every region this year.'), after[1].text], [true, 'Notes Prices are in euros. Café tables seat four.'], 'poppler still reads the words');
    after.forEach((p, i) => { near(p.w, before[i].w, 0.01, 'page width'); near(p.h, before[i].h, 0.01, 'page height'); });
    near(after[0].w, 595.28, 0.01); near(after[0].h, 841.89, 0.01);
    // The picture is drawn 450 pt wide at (72, 180): its red square has its middle at (297, 512) from the top left, and pixel (300, 300) of the gradient is at (128, 418).
    [200, 40, 60].forEach((c, i) => { near(before[0].px(297, 512)[i], c, 10, 'red square before'); near(after[0].px(297, 512)[i], c, 12, 'red square after'); });
    [65, 109, 181].forEach((c, i) => { near(before[0].px(128, 418)[i], c, 12, 'gradient before'); near(after[0].px(128, 418)[i], c, 14, 'gradient after'); });
    eq([r.rows[0][1].copy, r.rows[1][1].copy, r.rows[3][1], r.rows[4][1]], [String(src.size), String(out.blob.size), 1, 1], 'sizes and counts in the rows');
    near(Number(r.rows[2][1].copy), (1 - out.blob.size / src.size) * 100, 0.06, 'saving in per cent');
    const sizes = {};
    for (const s of ['l', 'm', 's']) sizes[s] = (await run({ s }, [src])).files[0];
    eq(src.size > sizes.l.blob.size && sizes.l.blob.size > sizes.m.blob.size && sizes.m.blob.size > sizes.s.blob.size, true, 'stronger is smaller');
    eq([(await facts(sizes.l))[0].slice(0, 2), (await facts(sizes.s))[0].slice(0, 2)], [[2400, 1600], [1100, 733]], 'largest side by strength');
    eq((await read(sizes.s))[0].text, before[0].text, 'strong keeps the text');
    // Compressing the result again must not chew on the picture a second time for a small gain.
    r = await run({}, [new File([out.blob], 'again.pdf')]);
    eq([r.files[0].blob.size, r.rows[4][1], /could not be made smaller/.test(r.note)], [out.blob.size, 0, true], 'a second pass leaves the file alone');

    // No pictures: the same bytes come back.
    const plain = await make(2);
    r = await run({}, [plain]);
    const [a, b] = [await raw(plain), await raw(r.files[0])];
    eq([r.files[0].name, b.length, b.every((v, i) => v === a[i]), r.rows[2][1].copy, r.rows[3][1], /no pictures/.test(r.note)], ['sample.pdf', a.length, true, '0', 0, true], 'a PDF without pictures comes back as it was');

    // Pictures stored without loss: plain RGB and plain grey become JPEG, at the same place on the page.
    const flate = async (c) => {
      const d = await P.loadPdf(await raw(await make(1)));
      const [w, h] = [900, 600];
      const data = new Uint8Array(w * h * c);
      let s = 3;
      for (let i = 0; i < w * h; i++) { s = (s * 16807) % 2147483647; const v = (i % w) / 4 + (s & 31); for (let k = 0; k < c; k++) data[i * c + k] = [v, 255 - v, v / 2][k]; }
      const name = d.getPage(0).node.newXObject('Pic', d.context.register(d.context.flateStream(data, { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, BitsPerComponent: 8, ColorSpace: c === 3 ? 'DeviceRGB' : 'DeviceGray' })));
      d.getPage(0).node.addContentStream(d.context.register(d.context.flateStream(`q 300 0 0 200 56 300 cm ${name} Do Q`)));
      return new File([await d.save()], 'lossless.pdf');
    };
    for (const [c, colour, want] of [[3, 'DeviceRGB', [128, 127, 64]], [1, 'DeviceGray', [128, 128, 128]]]) {
      const f = await flate(c);
      eq(await facts(f), [[900, 600, '/FlateDecode', colour, false]], 'made a lossless picture');
      r = await run({ s: 'l' }, [f]);
      eq(await facts(r.files[0]), [[900, 600, '/DCTDecode', 'DeviceRGB', false]], colour + ' becomes a JPEG');
      eq(r.files[0].blob.size < f.size * 0.6, true, colour + ' gets smaller');
      const [p, q] = [await read(f), await read(r.files[0])];
      // The middle of the picture, 300 pt wide at (56, 300).
      want.forEach((v, i) => { near(p[0].px(206, 442)[i], v, 8, colour + ' before'); near(q[0].px(206, 442)[i], v, 12, colour + ' after'); });
      eq([q.length, q[0].text], [1, p[0].text], 'text beside a lossless picture');
    }
    // A picture with see-through parts keeps its mask and is left alone; one whose mask hides nothing is treated as plain.
    const noise = (g, w, h) => { const d = g.createImageData(w, h); let s = 5; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; d.data[i] = s & 255; d.data[i + 1] = (s >> 8) & 255; d.data[i + 2] = (s >> 16) & 255; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); };
    const page = async (png) => new File([await P.imagesToPdf([{ bytes: await raw(png), kind: 'png' }], 'a4', 'auto', 0)], 'png.pdf');
    let f = await page(await image(600, 400, (g) => { noise(g, 300, 400); }));
    eq((await facts(f)).filter((x) => x[1] === 400 && x[3] === 'DeviceRGB').map((x) => x[4]), [true], 'the half-clear picture has a mask');
    r = await run({ s: 's' }, [f]);
    eq([r.rows[4][1], r.files[0].blob.size, /could not be made smaller/.test(r.note)], [0, f.size, true], 'see-through pictures are left alone');
    f = await page(await image(600, 400, (g) => { noise(g, 600, 400); }));
    r = await run({ s: 's' }, [f]);
    eq([(await facts(r.files[0])).filter((x) => x[3] === 'DeviceRGB').map((x) => [x[2], x[4]]), r.rows[4][1], r.files[0].blob.size < f.size * 0.5], [[['/DCTDecode', false]], 1, true], 'a picture whose mask hides nothing is compressed');
    eq((await read(r.files[0])).length, 1, 'poppler opens it');

    await fails(run({}, [new File([(await lock(await raw(plain), { userPassword: 'x' })).bytes], 'locked.pdf')]), /password-protected/);
    await fails(run({}, [new File(['hello'], 'a.pdf')]), /could not be read as a PDF/);
  },

  'unlock-pdf': async ({ run, read, raw, eq, fails, make, same, P, specs }) => {
    const { lock } = await import('/src/specs/pdfSecure.ts');
    const m = await (await import('/src/specs/pdfConvert.ts')).pdfjs();
    // pdf.js: pages and the first words, or a refusal.
    const open = async (f, password) => { const task = m.getDocument({ data: await raw(f), password, useWorkerFetch: false }); try { const d = await task.promise; return [d.numPages, (await (await d.getPage(1)).getTextContent()).items.map((i) => i.str).join(' ').slice(0, 16)]; } finally { await task.destroy(); } };
    const ascii = async (f) => new TextDecoder('latin1').decode(await raw(f));
    const report = (await specs['protect-pdf'].files.sample())[0];
    const plain = await read(report);
    const NOTES = 'Notes Prices are in euros. Café tables seat four.';

    // The sample is really locked: three other readers refuse it, and pdf.js opens it only with the password the field shows.
    const [locked] = await specs['unlock-pdf'].files.sample();
    eq(specs['unlock-pdf'].fields[0].value, 'sample');
    await fails(read(locked), /password/i);
    await fails(P.loadPdf(await raw(locked)), /password-protected/);
    await fails(open(locked), /password/i);
    eq(await open(locked, 'sample'), [2, 'Quarterly Report'], 'pdf.js opens the sample with its password');

    let r = await run();
    let p = await read(r.files[0]);
    eq([r.files[0].name, r.rows[0][1], /password is removed/.test(r.note)], ['confidential-unlocked.pdf', 2, true]);
    eq([p.length, p.map((x) => x.text), p[1].text], [2, plain.map((x) => x.text), NOTES], 'poppler reads every word without a password');
    eq([/Encrypted:\s+no/.test(p.info), /Title:\s+Quarterly Report/.test(p.info)], [true, true], 'not encrypted, and the title is kept: ' + p.info);
    same(plain[0], p[0], 1, 0, 0, 'the page looks as before');
    eq((await P.loadPdf(await raw(r.files[0]))).getPageCount(), 2, 'plain pdf-lib opens it without a password');
    eq(await open(r.files[0]), [2, 'Quarterly Report'], 'pdf.js opens it without a password');
    const t = await ascii(r.files[0]);
    eq([t.includes('/Encrypt'), t.includes('/Standard')], [false, false], 'nothing of the lock is left in the file');

    // Only restricted: opens freely, so no password is needed, and a stale one in the field does no harm.
    const limited = new File([(await lock(await raw(report), { ownerPassword: 'boss', permissions: { printing: false } })).bytes], 'limited.pdf');
    const lim = await read(limited);
    eq(/Encrypted:\s+yes \(print:no copy:no change:no addNotes:no/.test(lim.info), true, 'restricted: ' + lim.info);
    for (const pw of ['', 'sample', 'boss']) {
      r = await run({ p: pw }, [limited]);
      p = await read(r.files[0]);
      eq([/Encrypted:\s+no/.test(p.info), p[1].text, /opened without a password/.test(r.note)], [true, NOTES, pw !== 'boss'], 'restrictions removed with “' + pw + '”');
    }
    // Older ciphers, with the user password and with the owner password.
    for (const algorithm of ['AES-128', 'RC4-128', 'RC4-40']) {
      const f = new File([(await lock(await raw(report), { userPassword: 'old', ownerPassword: 'older', algorithm, allowWeakCryptography: true, permissions: {} })).bytes], 'old.pdf');
      await fails(read(f), /password/i);
      for (const pw of ['old', 'older']) {
        p = await read((await run({ p: pw }, [f])).files[0]);
        eq([/Encrypted:\s+no/.test(p.info), p.map((x) => x.text)], [true, plain.map((x) => x.text)], algorithm + ' with ' + pw);
      }
      await fails(run({ p: 'Old' }, [f]), /does not open this PDF/);
    }

    await fails(run({ p: 'wrong' }), /does not open this PDF/);
    await fails(run({ p: '' }), /needs a password/);
    await fails(run({}, [await make(1)]), /nothing to remove/);
    await fails(run({}, [new File(['hello'], 'a.pdf')]), /could not be read as a PDF/);
    // A security handler other than the standard one.
    const odd = await raw(locked);
    odd[(await ascii(locked)).indexOf('/Filter /Standard') + 14] = 52;
    await fails(run({}, [new File([odd], 'odd.pdf')]), /cannot read/);

    // Two files that Apple's PDFKit locked (RC4, user password “apple”, owner password “owner”), each from a two-page PDF titled “Apple Test” by “Jo Bloggs”.
    const file = (b64, name) => new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name);
    const apple = file('JVBERi0xLjcKJcTl8uXrp/Og0MTGCjEgMCBvYmoKPDwgL0NvdW50IDIgL0tpZHMgWyAyIDAgUiAzIDAgUiBdIC9UeXBlIC9QYWdlcyA+PgplbmRvYmoKNCAwIG9iago8PCAvUGFnZXMgMSAwIFIgL1R5cGUgL0NhdGFsb2cgPj4KZW5kb2JqCjUgMCBvYmoKPDwgL0F1dGhvciA8ZmY5Y2RhNDQxMzdmODQ5YTAyYjkzOWMwMzhjZDIzYTNjMThmMGYxNz4gL1Byb2R1Y2VyIDxmZjljZGE3ZTEzNzQ4NGRjMDJkNjM5YzAzOGNiMjNhNmMxYzgwZjRjZTU4MDhjZWYxYmFiNTJhYWI4Yjc1YzAzMTIwODY3MGMwOWY3ZDMxMDA1N2I2MDhhNGUzOWU2ZDJlMDJiMDUzNTFmMjRkYWU4M2EzY2Y1NGQzNjk1N2QxOWM2MmZlOTNkZDJkNzk5YjZiYTlhOGVmMmM0OGEwOTFiZThiM2ZlY2RiNDcxOGQ4YjA0YjQ+Ci9DcmVhdGlvbkRhdGUgKEVZ6D4hJrWIMMNcMDEwmlwwMTKQXDAyMPabKSAvTW9kRGF0ZSAoRVnoPiEmtYgww1wwMTCaXDAxMpBcMDIw9pspCi9DcmVhdG9yIDxmZjljZGE3ZTEzNzQ4NGRjMDJkNjM5YzAzOGNiMjNhNmMxYzgwZjRjZTU4MDhjZWYxYmFiNTJhYWI4Yjc1YzAzMTIwODY3MGMwOWY3ZDMxMDA1N2I2MDhhNGUzOWU2ZDJlMDJiMDUzNTFmMjRkYWU4M2EzY2Y1NGQzNjk1N2QxOWM2MmZlOTNkZDJkNzk5YjZiYTlhOGVmMmM0OGEwOTFiZThiM2ZlY2RiNDcxOGQ4YjA0YjQ+Ci9UaXRsZSA8ZmY5Y2RhNGYxMzYwODRjYTAyOTczOWM5Mzg4MjIzOTBjMThkMGYxN2U1OWM+ID4+CmVuZG9iago2IDAgb2JqCjw8IC9FbmNvZGluZyAvV2luQW5zaUVuY29kaW5nIC9CYXNlRm9udCAvSGVsdmV0aWNhIC9TdWJ0eXBlIC9UeXBlMSAvVHlwZSAvRm9udAo+PgplbmRvYmoKMiAwIG9iago8PCAvQ29udGVudHMgWyA3IDAgUiBdIC9NZWRpYUJveCBbIDAgMCA1OTUuMjggODQxLjg5IF0gL1Jlc291cmNlcyA8PCAvRXh0R1N0YXRlCjw8ID4+IC9YT2JqZWN0IDw8ID4+IC9Gb250IDw8IC9IZWx2ZXRpY2EtNzA5ODQ4MDc4OSA2IDAgUiA+PiA+PiAvQW5ub3RzIFsKXSAvUGFyZW50IDEgMCBSIC9UeXBlIC9QYWdlID4+CmVuZG9iago3IDAgb2JqCjw8IC9MZW5ndGggMTEyIC9GaWx0ZXIgL0ZsYXRlRGVjb2RlID4+IApzdHJlYW0K+pUmI/E8hGWCSEZE/fLUPcCpQpIgsweHOGlDOc6KqoVVX5/Zy1UXMQRTkffo+wBQQlFPzbB6nehmJEM5SqdavdIptFCxy3MKb7RnBrKdNI1ueEu3A1YKpKfaktlADYohpuOHw+j2+Xy5dWO/VHpPugplbmRzdHJlYW0KZW5kb2JqCjMgMCBvYmoKPDwgL0NvbnRlbnRzIFsgOCAwIFIgXSAvTWVkaWFCb3ggWyAwIDAgNTk1LjI4IDg0MS44OSBdIC9SZXNvdXJjZXMgPDwgL0V4dEdTdGF0ZQo8PCA+PiAvWE9iamVjdCA8PCA+PiAvRm9udCA8PCAvSGVsdmV0aWNhLTk3NDI2ODI1NjggNiAwIFIgPj4gPj4gL0Fubm90cyBbCl0gL1BhcmVudCAxIDAgUiAvVHlwZSAvUGFnZSA+PgplbmRvYmoKOCAwIG9iago8PCAvTGVuZ3RoIDEwOSAvRmlsdGVyIC9GbGF0ZURlY29kZSA+PiAKc3RyZWFtCvbQ2Hx7MT3qinW/CiagsTTHUC4uq+yU2KBYHTJMXUsZHAk7okfLPfcq5VwUBiknPhNni8dBEPY5Iz+1f+X41eyBUshSY1SBSH+3ixJEQWQAagaml1TJ2BS0ykZEGvpJl03pNbrB/6Ju9FNHRdgKZW5kc3RyZWFtCmVuZG9iago5IDAgb2JqCjw8IC9QIC00IC9VIDwxOTEyYmU5MzIyMDg4MjVmYWY4YTIzODg1N2QzZTM2YTAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwPgovViAyIC9PIDwxZmEwOTY0MWM1NmVmMjk4Zjc3NWFiOTM2NDQxODAwYzgyZTUyNTJkZTBiMGZkYzEyMDU4MjMwNjNlNTZjMzI2PgovTGVuZ3RoIDEyOCAvUiAzIC9GaWx0ZXIgL1N0YW5kYXJkID4+CmVuZG9iagp4cmVmCjAgMTAKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDIyIDAwMDAwIG4gCjAwMDAwMDA4MjUgMDAwMDAgbiAKMDAwMDAwMTIxMCAwMDAwMCBuIAowMDAwMDAwMDg3IDAwMDAwIG4gCjAwMDAwMDAxMzYgMDAwMDAgbiAKMDAwMDAwMDcyOCAwMDAwMCBuIAowMDAwMDAxMDI1IDAwMDAwIG4gCjAwMDAwMDE0MTAgMDAwMDAgbiAKMDAwMDAwMTU5MiAwMDAwMCBuIAoKdHJhaWxlcgo8PCAvRW5jcnlwdCA5IDAgUiAvSW5mbyA1IDAgUiAvSUQgWyA8ZDdjNjFjZDUyMTRiOTI3MTFlNTk4YjQwZTk1ZDU5ZjU+IDxkN2M2MWNkNTIxNGI5MjcxMWU1OThiNDBlOTVkNTlmNT4KXSAvUm9vdCA0IDAgUiAvU2l6ZSAxMCA+PiAKc3RhcnR4cmVmCjE3OTkKJSVFT0YK', 'apple.pdf');
    await fails(read(apple), /password/i);
    for (const pw of ['apple', 'owner']) {
      r = await run({ p: pw }, [apple]);
      p = await read(r.files[0]);
      eq([p.map((x) => x.text), /Encrypted:\s+no/.test(p.info), /Title:\s+Apple Test/.test(p.info), /Author:\s+Jo Bloggs/.test(p.info), (await ascii(r.files[0])).includes('/Encrypt'), (await P.loadPdf(await raw(r.files[0]))).getPageCount()], [['Hello from page one', 'Second page here'], true, true, true, false, 2], 'a file locked by Apple, with ' + pw);
    }
    await fails(run({ p: 'Apple' }, [apple]), /does not open this PDF/);
    // The second was made from a PDF with packed objects, which PDFKit leaves in the file as dead weight. The library alone takes those for live ones and would hand out a damaged copy.
    const leftovers = file('JVBERi0xLjcKJcTl8uXrp/Og0MTGCjEgMCBvYmoKPDwgL0NvdW50IDIgL0tpZHMgWyAyIDAgUiAzIDAgUiBdIC9UeXBlIC9QYWdlcyA+PgplbmRvYmoKNCAwIG9iago8PCAvUGFnZXMgMSAwIFIgL1R5cGUgL0NhdGFsb2cgPj4KZW5kb2JqCjUgMCBvYmoKPDwgL0F1dGhvciA8Y2QyNjAzOGM1MTBjNDc1YWFiOGE5MmY1M2NiOWNiNzk1ZDZhMDA0Nj4gL1Byb2R1Y2VyIDxjZDI2MDNiNjUxMDc0NzFjYWJlNTkyZjUzY2JmY2I3YzVkMmQwMDFkNDYzM2ZlYTZlNjZiMzE4OGIyMTY1ZjZmMTIxYTFlMDU5ZTU1YTVkNDBiODM5YTQxMjliMWQ4OThmNTAyM2ZmYmI3N2Q3M2Q1MjM0MzFlNWZiZTExYjg0MDAzZWFkZGZjZGNiOThmZDYxMjdhMmY3MzMyNzhiMzMyODk0YWJkMjdkMWMxMzkwODg5MmU+Ci9DcmVhdGlvbkRhdGUgKHfjMfZjVXZImfCjr1wwMTbk+CxcMDA3KSAvTW9kRGF0ZSAod+Mx9mNVdkiZ8KOvXDAxNuT4LFwwMDcpCi9DcmVhdG9yIDxjZDI2MDNiNjUxMDc0NzFjYWJlNTkyZjUzY2JmY2I3YzVkMmQwMDFkNDYzM2ZlYTZlNjZiMzE4OGIyMTY1ZjZmMTIxYTFlMDU5ZTU1YTVkNDBiODM5YTQxMjliMWQ4OThmNTAyM2ZmYmI3N2Q3M2Q1MjM0MzFlNWZiZTExYjg0MDAzZWFkZGZjZGNiOThmZDYxMjdhMmY3MzMyNzhiMzMyODk0YWJkMjdkMWMxMzkwODg5MmU+Ci9UaXRsZSA8Y2QyNjAzODc1MTEzNDcwYWFiYTQ5MmZjM2NmNmNiNGE1ZDY4MDA0NjQ2MmY+ID4+CmVuZG9iago2IDAgb2JqCjw8IC9FbmNvZGluZyAvV2luQW5zaUVuY29kaW5nIC9CYXNlRm9udCAvSGVsdmV0aWNhIC9TdWJ0eXBlIC9UeXBlMSAvVHlwZSAvRm9udAo+PgplbmRvYmoKMiAwIG9iago8PCAvQ29udGVudHMgWyA3IDAgUiBdIC9NZWRpYUJveCBbIDAgMCA1OTUuMjggODQxLjg5IF0gL1Jlc291cmNlcyA8PCAvRXh0R1N0YXRlCjw8ID4+IC9YT2JqZWN0IDw8ID4+IC9Gb250IDw8IC9IZWx2ZXRpY2EtNzA5ODQ4MDc4OSA2IDAgUiA+PiA+PiAvQW5ub3RzIFsKXSAvUGFyZW50IDEgMCBSIC9UeXBlIC9QYWdlID4+CmVuZG9iago3IDAgb2JqCjw8IC9MZW5ndGggMTEyIC9GaWx0ZXIgL0ZsYXRlRGVjb2RlID4+IApzdHJlYW0KoA0aV6+o9Tm3dWKE2uR0gLkl4+RCujEusFAG21fykfNQsuJKBz3SsVfkVgSguXCrtJ1sLm749Nrbu+LCZooWlAptUGoyyGDz8wXWBuIhQaIwPCNdpJdClx/hsXXygaznDVd3fE14q0/ap+xFLMTrxwplbmRzdHJlYW0KZW5kb2JqCjMgMCBvYmoKPDwgL0NvbnRlbnRzIFsgOCAwIFIgXSAvTWVkaWFCb3ggWyAwIDAgNTk1LjI4IDg0MS44OSBdIC9SZXNvdXJjZXMgPDwgL0V4dEdTdGF0ZQo8PCA+PiAvWE9iamVjdCA8PCA+PiAvRm9udCA8PCAvSGVsdmV0aWNhLTk3NDI2ODI1NjggNiAwIFIgPj4gPj4gL0Fubm90cyBbCl0gL1BhcmVudCAxIDAgUiAvVHlwZSAvUGFnZSA+PgplbmRvYmoKOCAwIG9iago8PCAvTGVuZ3RoIDEwOSAvRmlsdGVyIC9GbGF0ZURlY29kZSA+PiAKc3RyZWFtCnScupJPvVkTDNTnd8hrwLpRr71g3uA5R7WHIUcLkObEOCrbml11BPd6jDvfkrPslLvXcNz5I/+iumBUlkkqVtTjEG+c8k+SJwaL1LblT1SO6pGk5SRf5P6GYRbRirIyc88Kvi4qgy4WhNX7DvAKZW5kc3RyZWFtCmVuZG9iago5IDAgb2JqCjw8IC9GaXJzdCAzMiAvTGVuZ3RoIDQzNCAvVHlwZSAvT2JqU3RtIC9OIDYgL0ZpbHRlciAvRmxhdGVEZWNvZGUgPj4gCnN0cmVhbQqq61bWwVMngGhhTb7cp+F4EeVsD/qhGRztwjqDQVscQ1gDjFlxNwG5SyRz+Ik9JKE4RgR6uXifnkTgiGtpDIFK2COTO9gnP7eEP7YdJZdSaHvTsYbTwZOeEbajNSMKvlHWj4sPTYfAzm7ICf8AZ12MOyDO4R5MnFXuv389sIMTk2RUSNSJE5s7eTjDmRNPfd88kek9wT1YKvLCnz3ler7d+qSpjencpiDx9TjNE09w4lb0yaUgXNLz7Od/JLtZzLezH5B/GKpcGpxszitDOuBCaR/4Se2dgYyC9be/QVN0QOQ+v6Hh5KMuaMnFFfNPuTaroTEot2cgWox1JTt3LklvknQtqrI2lid/hqAe3VkYXz16j8l7WtqxcpoiO+ZRRT2V6Cc6peOyVt73fySJ0queAQf4so2Q2OvhFiZBgR+WsWWGaa2b0IWAY8RfV8K2pj16FSZlPRvXNamOcelCXj7oo8jQPTHmV96N6jjQ26/1m0wV7CSLnST19Y+SAc6v6QsEuPNiWdA3XmXAErpdrmwTADqv0e6rsg/MLhkJxq/c6E8pub1kugif4qkKp2HWTIJVAwplbmRzdHJlYW0KZW5kb2JqCjEwIDAgb2JqCjw8IC9JbmRleCBbIDAgMTEgXSAvVyBbIDEgMiAyIF0gL0xlbmd0aCA0NyAvRmlsdGVyIC9GbGF0ZURlY29kZSAvSW5mbyA1IDAgUgovU2l6ZSAxMSAvVHlwZSAvWFJlZiAvUm9vdCA0IDAgUiA+PiAKc3RyZWFtCrrsLP+l/D3fSrEcqes2Qo6H4sjqpf0GS5O4rhexcf8W/Pi8lYpTPYPZRCBjR6HNCmVuZHN0cmVhbQplbmRvYmoKMTEgMCBvYmoKPDwgL1AgLTQgL1UgPDIyOTBlOTBlODMyNGNhMGI3MmZlNzFiNmI1ZTg5YzNkMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA+Ci9WIDIgL08gPDFmYTA5NjQxYzU2ZWYyOThmNzc1YWI5MzY0NDE4MDBjODJlNTI1MmRlMGIwZmRjMTIwNTgyMzA2M2U1NmMzMjY+Ci9MZW5ndGggMTI4IC9SIDMgL0ZpbHRlciAvU3RhbmRhcmQgPj4KZW5kb2JqCnhyZWYKMCAxMgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMjIgMDAwMDAgbiAKMDAwMDAwMDgxOSAwMDAwMCBuIAowMDAwMDAxMjA0IDAwMDAwIG4gCjAwMDAwMDAwODcgMDAwMDAgbiAKMDAwMDAwMDEzNiAwMDAwMCBuIAowMDAwMDAwNzIyIDAwMDAwIG4gCjAwMDAwMDEwMTkgMDAwMDAgbiAKMDAwMDAwMTQwNCAwMDAwMCBuIAowMDAwMDAxNTg2IDAwMDAwIG4gCjAwMDAwMDIxMjIgMDAwMDAgbiAKMDAwMDAwMjMxNiAwMDAwMCBuIAoKdHJhaWxlcgo8PCAvRW5jcnlwdCAxMSAwIFIgL0luZm8gNSAwIFIgL0lEIFsgPDJkZmY4ZDQzODk1ZjRiOGZlNmU2ODYwMzZiZWVhZDUwPiA8MmRmZjhkNDM4OTVmNGI4ZmU2ZTY4NjAzNmJlZWFkNTA+Cl0gL1Jvb3QgNCAwIFIgL1NpemUgMTIgPj4gCnN0YXJ0eHJlZgoyNTI0CiUlRU9GCg==', 'leftovers.pdf');
    for (const pw of ['apple', 'owner']) {
      r = await run({ p: pw }, [leftovers]);
      p = await read(r.files[0]);
      const t = await ascii(r.files[0]);
      eq([p.map((x) => x.text), /Encrypted:\s+no/.test(p.info), /Title:\s+Apple Test/.test(p.info), /Author:\s+Jo Bloggs/.test(p.info), t.includes('/Encrypt'), t.includes('/Dead'), (await P.loadPdf(await raw(r.files[0]))).getPageCount()], [['Hello from page one', 'Second page here'], true, true, true, false, false, 2], 'a file locked by Apple with dead packed objects, with ' + pw + ': ' + p.info);
    }
  },

  'protect-pdf': async ({ run, read, raw, eq, fails, make, same, P, specs }) => {
    const m = await (await import('/src/specs/pdfConvert.ts')).pdfjs();
    // pdf.js: pages, the words of page 1 and what the file allows, or a refusal.
    const open = async (f, password) => { const task = m.getDocument({ data: await raw(f), password, useWorkerFetch: false }); try { const d = await task.promise; return { n: d.numPages, t: (await (await d.getPage(1)).getTextContent()).items.map((i) => i.str).join(' '), may: [...((await d.getPermissions()) ?? [])].sort((a, b) => a - b) }; } finally { await task.destroy(); } };
    const src = await make(2);
    const first = await read(src);
    const FOX = 'The quick brown fox jumps over the lazy dog.';

    let r = await run({ p: 'open sesame' }, [src]);
    const out = r.files[0];
    eq([out.name, r.rows[0][1], r.rows[2][1], /cannot be opened without the password\.$/.test(r.note)], ['sample-protected.pdf', 2, 'AES-256', true]);
    // Without the password: poppler, plain pdf-lib and pdf.js all refuse. A password that differs by one capital is refused too.
    await fails(read(out), /password/i);
    await fails(P.loadPdf(await raw(out)), /password-protected/);
    await fails(open(out), /password/i);
    await fails(open(out, 'Open sesame'), /password/i);
    // With it, pdf.js reads the pages. 4 print, 8 change, 16 copy, 32 notes, 256 forms, 512 screen readers, 1024 arrange, 2048 print sharply.
    let o = await open(out, 'open sesame');
    eq([o.n, o.t.startsWith('Page 1'), o.t.includes(FOX), o.may], [2, true, true, [4, 8, 16, 32, 256, 512, 1024, 2048]], 'pdf.js opens it with the password');
    const t = new TextDecoder('latin1').decode(await raw(out));
    eq([/\/V 5\b/.test(t), /\/R 6\b/.test(t), /\/AESV3\b/.test(t), t.includes('quick brown')], [true, true, true, false], 'AES-256, revision 6');
    // And back: unlocked with the password, poppler reads the same words on the same pages.
    const back = async (f, p) => read((await specs['unlock-pdf'].run({ files: [new File([f.blob], 'p.pdf')], s: { p }, n: {}, b: {} })).files[0]);
    let p = await back(out, 'open sesame');
    eq([p.length, p.map((x) => x.text), p[0].text.startsWith('Page 1 ' + FOX), /Encrypted:\s+no/.test(p.info)], [2, first.map((x) => x.text), true, true], 'unlocked again');
    same(first[0], p[0], 1, 0, 0, 'the page looks as before');
    eq([Math.abs(p[0].w - first[0].w) < 0.01, Math.abs(p[0].h - first[0].h) < 0.01], [true, true], 'page size');

    // Limits: each box takes away its own rights, and the password still opens the file.
    for (const [k, may] of [['pr', [8, 16, 32, 256, 512, 1024]], ['cp', [4, 8, 32, 256, 512, 1024, 2048]], ['ed', [4, 16, 512, 2048]]]) {
      r = await run({ p: 'open sesame', [k]: '' }, [src]);
      o = await open(r.files[0], 'open sesame');
      eq([o.n, o.may, /most PDF readers respect/.test(r.note)], [2, may, true], 'limits without ' + k);
      await fails(read(r.files[0]), /password/i);
    }
    eq((await back(r.files[0], 'open sesame'))[0].text, first[0].text, 'a limited file is unlocked with its password');

    // Passwords at the edges.
    o = await open((await run({ p: 'x'.repeat(127) }, [src])).files[0], 'x'.repeat(127));
    eq(o.n, 2, '127 characters');
    await fails(run({ p: 'x'.repeat(128) }, [src]), /too long/);
    await fails(run({ p: 'é'.repeat(64) }, [src]), /too long/);
    r = await run({ p: 'pässwörd 👩‍👩‍👧' }, [src]);
    eq([/accented letters or emoji/.test(r.note), (await open(r.files[0], 'pässwörd 👩‍👩‍👧')).n], [true, 2], 'umlauts and emoji');
    await fails(open(r.files[0], 'passwörd 👩‍👩‍👧'), /password/i);

    // An archive copy gets its password, and the note says what that costs.
    const d = await P.loadPdf(await raw(await make(1)));
    d.catalog.set(d.context.obj('Metadata'), d.context.register(d.context.stream('<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>2</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>', { Type: 'Metadata', Subtype: 'XML' })));
    r = await run({ p: 'open sesame' }, [new File([await d.save()], 'archive.pdf')]);
    eq([/PDF\/A/.test(r.note), (await open(r.files[0], 'open sesame')).n], [true, 1], 'an archive copy');
    await fails(read(r.files[0]), /password/i);

    // A file that Preview saved again still carries its old packed objects, which the library alone unpacks over the live ones (scripts/pdfkit-sample.mjs).
    const saved = new File([Uint8Array.from(atob((await import('/scripts/pdfkit-sample.mjs')).default), (c) => c.charCodeAt(0))], 'preview.pdf');
    r = await run({ p: 'open sesame' }, [saved]);
    o = await open(r.files[0], 'open sesame');
    const q = await back(r.files[0], 'open sesame');
    eq([o.n, o.t.includes('Page one alpha'), q.map((x) => x.text.trim()), /Title:\s+Quarterly Report/.test(q.info), /Author:\s+Anna Example/.test(q.info)], [2, true, ['Page one alpha', 'Page two bravo'], true, true], 'a file Preview saved again: ' + q.info);

    await fails(run({}, [new File([out.blob], 'p.pdf')]), /already protected/);
    await fails(run({}, [new File(['hello'], 'a.pdf')]), /could not be read as a PDF/);
  },
};
