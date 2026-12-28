// Known answers for the spreadsheet and PDF table converters. Each function is
// sent as text into the page by browser-check.mjs, so it can use only its arguments.
// The layout figures are worked out by hand from Helvetica's metrics (a digit is 0.556 em wide).
export default {
  'excel-to-pdf': async ({ run, read, eq, near, fails, image, pack }) => {
    // What poppler reads on a page, as lines from the top, each from left to right.
    const lines = (p) => { const out = []; for (const w of [...p.words].sort((a, b) => a.y - b.y || a.x - b.x)) { const l = out[out.length - 1]; if (l && Math.abs(w.y - l.y) < 3) l.ws.push(w); else out.push({ y: w.y, ws: [w] }); } return out.map((l) => l.ws.sort((a, b) => a.x - b.x).map((w) => w.t).join(' ')); };
    const csv = (rows, name = 'table.csv') => new File([rows.map((r) => r.join(',')).join('\n') + '\n'], name, { type: 'text/csv' });
    const inside = (p) => p.every((q) => q.words.every((w) => w.x >= 35.5 && w.x1 <= q.w - 35.5 && w.y >= 35 && w.y1 <= q.h - 35));

    // The sample: two sheets, each from a new page, every cell in its row.
    let r = await run(); let p = await read(r.files[0]);
    eq(p.map(lines), [['Orders', 'Item Quantity Price Note', 'Desk lamp 2 24.75 Ships in a week', 'Oak shelf 1 129 Needs two people to carry, so book a delivery slot', 'Wall paint 6 11.95'], ['Shops', 'City Opened', 'Leeds 2019', 'Bristol 2022']], 'sample');
    eq([r.files[0].name, r.rows], ['orders.pdf', [['Pages', 2], ['Orders', '4 rows, 4 columns'], ['Shops', '3 rows, 2 columns']]]);
    near(p[0].w, 595.28, 0.1, 'A4 wide'); near(p[0].h, 841.89, 0.1, 'A4 high');
    const w = (t) => p[0].words.find((x) => x.t === t);
    near(w('Item').x, 36 + 4.5, 0.5, 'first column starts after the margin and the padding');
    near(w('2').x1, w('6').x1, 0.3, 'figures are set to the right'); near(w('24.75').x1, w('129').x1, 0.3, 'figures are set to the right'); near(w('Quantity').x1, w('2').x1, 0.3, 'and so is their heading'); eq(w('Quantity').x < w('2').x, true);
    eq(w('Orders').y1 - w('Orders').y > (w('Item').y1 - w('Item').y) * 1.3, true, 'the name of the sheet is larger');
    // Grid lines: the left edge of the table, beside the first row under the heading.
    const edge = (q) => Math.min(q.px(35, 86)[0], q.px(36, 86)[0]);
    eq([edge(p[0]) < 245, edge((await read((await run({ g: '' })).files[0]))[0]) > 250], [true, true], 'grid lines');
    eq((await read((await run({ t: '' })).files[0])).map((q) => lines(q)[0]), ['Item Quantity Price Note', 'City Opened'], 'without the names of the sheets');
    p = await read((await run({ s: 'letter', o: 'l' })).files[0]); near(p[0].w, 792, 0.1, 'Letter on its side'); near(p[0].h, 612, 0.1); eq(lines(p[1])[3], 'Bristol 2022');

    // A long CSV: 19 pt for each row, so 38 rows under the heading of the first page and 39 on the next ones, the first row on each.
    const long = [['n', 'name'], ...Array.from({ length: 120 }, (_, i) => [i + 1, `name ${i + 1}`])];
    r = await run({}, [csv(long, 'long list.csv')]); p = await read(r.files[0]);
    const body = p.map((q, i) => lines(q).slice(i ? 1 : 2));
    eq([p.length, lines(p[0]).slice(0, 2), p.slice(1).map((q) => lines(q)[0]), body.map((b) => b.length)], [4, ['long list', 'n name'], ['n name', 'n name', 'n name'], [38, 39, 39, 4]], 'the first row is repeated');
    eq([body.flat().join('|'), inside(p), r.rows[0][1]], [long.slice(1).map((x) => x.join(' ')).join('|'), true, 4], 'every row once, in order, inside the margins');
    p = await read((await run({ h: '' }, [csv(long)])).files[0]); eq([lines(p[1])[0] === 'n name', p.flatMap(lines).filter((l) => l === 'n name').length], [false, 1], 'not repeated when switched off');
    // Other separators, quoted cells and line breaks in a cell.
    eq(lines((await read((await run({ t: '' }, [new File(['a;b\n"x, y";"line1\nline2"\n'], 's.csv')])).files[0]))[0]), ['a b', 'x, y line1', 'line2'], 'semicolons and quotes');

    // Eleven columns of ten digits are 11 × (5.56 + 0.9) = 71.06 em: 710.6 pt at 10 pt, wider than A4 upright (523.28) and narrower than A4 on its side (769.89).
    const wide = (cols, rows = 3) => [Array.from({ length: cols }, (_, c) => `c${c}`), ...Array.from({ length: rows }, (_, k) => Array.from({ length: cols }, (_, c) => String(1000000000 + k * 100 + c)))];
    r = await run({}, [csv(wide(11))]); p = await read(r.files[0]);
    near(p[0].w, 841.89, 0.1, 'a wide table turns the page'); eq([p.length, lines(p[0]).slice(1), /smaller|further/.test(r.note)], [1, wide(11).map((x) => x.join(' ')), false], 'wide table');
    // Upright it needs 523.28 / 71.06 = 7.36, so 7 pt: the first column then ends at 36 + 6.46 × 7 − 0.45 × 7.
    r = await run({ o: 'p' }, [csv(wide(11))]); p = await read(r.files[0]);
    near(p[0].w, 595.28, 0.1); eq([p.length, lines(p[0]).slice(1), /smaller letters/.test(r.note), /table \(7 pt\)/.test(r.note), inside(p)], [1, wide(11).map((x) => x.join(' ')), true, true, true], 'smaller letters');
    near(p[0].words.find((x) => x.t === '1000000000').x1, 36 + 6.46 * 7 - 0.45 * 7, 0.5, 'width of a column at 7 pt');
    // Sixty such columns do not fit even at 6 pt, where 13 of them take 503.9 pt: five tables of 13, 13, 13, 13 and 8 columns.
    r = await run({ o: 'p' }, [csv(wide(60), 'wide.csv')]); p = await read(r.files[0]);
    const cut = [[0, 13, 'wide (A–M)'], [13, 26, 'wide (N–Z)'], [26, 39, 'wide (AA–AM)'], [39, 52, 'wide (AN–AZ)'], [52, 60, 'wide (BA–BH)']];
    eq([p.length, /further tables/.test(r.note), /: wide\.$/.test(r.note), inside(p)], [5, true, true, true], 'columns that do not fit go on in further tables');
    eq(p.map(lines), cut.map(([a, b, title]) => [title, ...wide(60).map((x) => x.slice(a, b).join(' '))]), 'no column is lost');

    // A long cell wraps inside its column, and a cell taller than a page runs on over the next ones.
    const words = (k) => Array.from({ length: k }, (_, i) => `w${i}`).join(' ');
    p = await read((await run({}, [csv([['id', 'text'], ['7', words(150)], ['8', 'end']])])).files[0]);
    eq([p.length, p[0].words.filter((x) => /^w\d/.test(x.t)).map((x) => x.t).join(' '), lines(p[0]).length > 5, lines(p[0]).at(-1), inside(p)], [1, words(150), true, '8 end', true], 'wrapped cell');
    p = await read((await run({}, [csv([['id', 'text'], ['7', words(4000)], ['8', 'end']])])).files[0]);
    eq([p.length > 1, p.flatMap((q) => q.words).filter((x) => /^w\d/.test(x.t)).map((x) => x.t).join(' ') === words(4000), lines(p.at(-1)).at(-1), p.slice(1).every((q) => lines(q)[0].startsWith('id text')), inside(p)], [true, true, '8 end', true, true], 'a cell taller than a page');
    // Letters the built-in fonts lack are drawn as pictures; the rest stays text.
    r = await run({}, [csv([['word', 'meaning'], ['Привет', 'hello'], ['世界', 'world']])]); p = await read(r.files[0]); eq([p.length, lines(p[0]).slice(1)], [1, ['word meaning', 'hello', 'world']], 'other scripts');

    await fails(run({}, [new File(['%PDF-1.4\nhello'], 'a.pdf')]), /not a spreadsheet/); await fails(run({}, [await image(8, 8, (g) => g.fillRect(0, 0, 8, 8))]), /not a spreadsheet/);
    await fails(run({}, [new File([Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0])], 'old.xls')]), /old or password/); await fails(run({}, [await pack({ a: 'b' }, 'x.xlsx')]), /not an Excel/);
    await fails(run({}, [new File([''], 'empty.csv')]), /no rows/); await fails(run({}, [new File(['\n\n'], 'blank.csv')]), /no rows/);
    await fails(run({}, [new File(['a\n'.repeat(150001)], 'huge.csv')]), /more than 2,000 pages/);
  },
  'pdf-to-excel': async ({ run, eq, fails, text, image, P, make, raw, specs, pack }) => {
    const D = await import('/src/specs/documents.ts');
    const book = (r) => new File([r.files[0].blob], 'a.xlsx');
    const back = async (r) => (await D.readXlsx(book(r))).map((s) => [s.name, s.rows]);
    // Pages built by hand with pdf-lib: each piece of text at a fixed place, [x, y, text, set to the right].
    const blank = async () => (await P.loadPdf(await raw(await make(1)))).constructor.create();
    const pdf = async (pages, turn = 0) => {
      const doc = await blank(); const font = await P.pen(doc);
      for (const cells of pages) {
        const page = doc.addPage(turn ? [842, 595] : [595, 842]);
        if (turn) page.setRotation({ type: 'degrees', angle: turn });
        const frame = P.pageFrame(page);
        for (const [x, y, t, right] of cells) font.draw(page, t, { ...frame.at(right ? x - font.widthOfTextAtSize(t, 10) : x, y), size: 10, rotate: { type: 'degrees', angle: frame.rotation } });
      }
      return new File([await P.finish(doc)], 'list.pdf', { type: 'application/pdf' });
    };
    const R = true;
    const list = [
      [50, 780, 'Price list 2025'],
      [50, 750, 'Item'], [220, 750, 'Code'], [300, 750, 'Qty'], [480, 750, 'Price', R],
      [50, 732, 'Desk lamp'], [220, 732, 'A-17'], [300, 732, '2'], [480, 732, '24.50', R],
      [50, 714, 'Oak shelf, large'], [300, 714, '1'], [480, 714, '1,129.00', R],
      [50, 696, 'Paint'], [220, 696, '007'], [300, 696, '12'], [480, 696, '11.90', R],
      [50, 678, 'Total'], [480, 678, '1,165.40', R],
    ];
    const grid = [['Price list 2025', '', '', ''], ['Item', 'Code', 'Qty', 'Price'], ['Desk lamp', 'A-17', '2', '24.50'], ['Oak shelf, large', '', '1', '1,129.00'], ['Paint', '007', '12', '11.90'], ['Total', '', '', '1,165.40']];
    const f = await pdf([list]);
    let r = await run({ n: 't' }, [f]);
    eq(await back(r), [['Page 1', grid]], 'the grid, with the empty cells where they were');
    eq([r.files[0].name, r.files[0].blob.type, r.rows, r.table.head, r.table.rows], ['list.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', [['Page 1', '6 rows, 4 columns']], ['A', 'B', 'C', 'D'], grid]);
    // Figures are stored as numbers, without the comma of the thousands; a code with zeros in front stays text.
    r = await run({}, [f]);
    const kinds = Object.fromEntries(D.all(D.xml((await D.unzip(book(r), 'Excel file'))['xl/worksheets/sheet1.xml']), 'c').map((c) => [c.getAttribute('r'), [c.getAttribute('t'), c.textContent]]));
    eq([kinds.C3, kinds.D3, kinds.D4, kinds.D6, kinds.B5, kinds.A3, kinds.B4], [[null, '2'], [null, '24.50'], [null, '1129.00'], [null, '1165.40'], ['inlineStr', '007'], ['inlineStr', 'Desk lamp'], undefined], 'numbers are numbers');
    eq((await back(r))[0][1].map((x) => x[3]), ['', 'Price', '24.5', '1129', '11.9', '1165.4']);
    // Written the other way round.
    r = await run({ n: ',' }, [await pdf([[[50, 750, 'Sum'], [300, 750, 'Share'], [50, 732, '1.234,56'], [300, 732, '12,5'], [50, 714, '2.000'], [300, 714, '-3,25'], [50, 696, '1,234.56'], [300, 696, 'n/a']]])]);
    eq((await back(r))[0][1], [['Sum', 'Share'], ['1234.56', '12.5'], ['2000', '-3.25'], ['1,234.56', 'n/a']], 'decimal comma');
    // A true minus sign (U+2212), which the Symbol font has at the place of the hyphen. This file is written out byte by byte.
    const symbol = (cells) => {
      const s = cells.map(([x, y, t]) => `BT /F1 10 Tf 1 0 0 1 ${x} ${y} Tm (${t}) Tj ET`).join('\n');
      const parts = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${s.length} >>\nstream\n${s}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>'];
      let out = '%PDF-1.4\n';
      const at = parts.map((o, i) => { const a = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return a; });
      return new File([`${out}xref\n0 6\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${out.length}\n%%EOF\n`], 'minus.pdf');
    };
    const minus = await symbol([[50, 750, '-3,25'], [300, 750, '12,5'], [50, 732, '-1.234,56'], [300, 732, '7']]);
    eq((await back(await run({ n: 't' }, [minus])))[0][1], [['\u22123,25', '12,5'], ['\u22121.234,56', '7']], 'the PDF holds a true minus sign');
    eq((await back(await run({ n: ',' }, [minus])))[0][1], [['-3.25', '12.5'], ['-1234.56', '7']], 'a true minus sign is read as minus');
    r = await run({ f: 'csv' }, [f]);
    eq([r.files.map((x) => x.name), await text(r.files[0])], [['list-Page-1.csv'], 'Price list 2025,,,\nItem,Code,Qty,Price\nDesk lamp,A-17,2,24.50\n"Oak shelf, large",,1,"1,129.00"\nPaint,007,12,11.90\nTotal,,,"1,165.40"\n'], 'CSV');

    // Two pages: a sheet for each, or one below the other.
    const two = await pdf([list, [[50, 780, 'Name'], [300, 780, 'Town'], [50, 762, 'Anna'], [300, 762, 'Leeds']]]);
    eq(await back(await run({ n: 't' }, [two])), [['Page 1', grid], ['Page 2', [['Name', 'Town'], ['Anna', 'Leeds']]]], 'a sheet for each page');
    r = await run({ n: 't', m: 'one' }, [two]); eq([await back(r), r.rows], [[['All pages', [...grid, ['Name', 'Town', '', ''], ['Anna', 'Leeds', '', '']]]], [['All pages', '8 rows, 4 columns']]], 'all pages in one sheet');
    r = await run({ f: 'csv', m: 'one' }, [two]); eq([r.files.map((x) => x.name), (await text(r.files[0])).split('\n').slice(6, 8)], [['list.csv'], ['Name,Town,,', 'Anna,Leeds,,']]);
    // A page stored on its side and shown upright reads the same.
    eq(await back(await run({ n: 't' }, [await pdf([list], 90)])), [['Page 1', grid]], 'turned page');

    // A column filled in one row only stays a column, and a note across the table does not join the columns it crosses.
    const rows = Array.from({ length: 10 }, (_, i) => [`row ${i}`, i === 3 ? 'only' : '', `k${i}`, String(i * 1.5)]);
    const note = ['This note is long and runs across the first three columns of it', '', '', '9'];
    const sparse = [...rows.slice(0, 6), note, ...rows.slice(6)];
    r = await run({ n: 't' }, [await pdf([sparse.flatMap((x, i) => [[50, 780 - i * 16, x[0]], ...(x[1] ? [[200, 780 - i * 16, x[1]]] : []), ...(x[2] ? [[300, 780 - i * 16, x[2]]] : []), [480, 780 - i * 16, x[3], R]])])]);
    eq((await back(r))[0][1], sparse, 'a sparse column and a note across the table');

    // There and back: a workbook as a PDF and that PDF as a workbook.
    const sheet = [['name', 'qty', 'note'], ['Anna', '31', 'first'], ['Ben', '', 'x y z'], ['Cid', '7.5', '']];
    const other = [['a', 'b'], ['1', '2']];
    const made = (t) => specs['excel-to-pdf'].run({ files: [new File([t], 'r.xlsx')], s: { s: 'a4', o: 'auto' }, n: { z: 10 }, b: { g: true, h: true, t: false } }).then((x) => new File([x.files[0].blob], 'r.pdf'));
    const packed = await pack(D.xlsxParts([{ name: 'Round', rows: sheet }, { name: 'Two', rows: other }], true, false), 'r.xlsx');
    eq(await D.readXlsx(packed).then((x) => x.map((s) => s.rows)), [sheet, other], 'the workbook itself');
    eq(await back(await run({}, [await made(packed)])), [['Page 1', sheet], ['Page 2', other]], 'xlsx to PDF to xlsx');
    // Over pages too: 39 rows of 19 pt on each, under the first row. Short figures in a column made wide by one long figure stay under their heading.
    const ids = [['id', 'name'], ...Array.from({ length: 120 }, (_, i) => [String(i + 1), `name ${i + 1}`]), ['1234567890', 'last']];
    const chunks = [0, 39, 78, 117].flatMap((k) => [ids[0], ...ids.slice(1 + k, 40 + k)]);
    eq((await back(await run({ m: 'one' }, [await made(await pack(D.xlsxParts([{ name: 'Ids', rows: ids }], true, false), 'i.xlsx'))])))[0][1], chunks, 'a long table there and back');
    // The sample, which has the name of the sheet above the table.
    r = await run(); eq([await back(r), r.rows], [[['Page 1', [['Price list', '', '', ''], ['Item', 'Code', 'In stock', 'Price'], ['Desk lamp', 'L-204', '12', '24.5'], ['Oak shelf, 80 cm', 'S-118', '3', '129'], ['Wall paint, white', '', '40', '31.9'], ['Door mat', 'M-007', '0', '9.95'], ['Garden bench', 'B-310', '2', '1149']]]], [['Page 1', '7 rows, 4 columns']]], 'sample');
    // Plain text has no columns: one cell for each line.
    eq((await back(await run({}, [await make(1)])))[0][1], [['Page 1'], ...Array(12).fill(['The quick brown fox jumps over the lazy dog.'])], 'text without columns');

    const pic = await image(60, 85, (g) => { g.fillStyle = '#c8283c'; g.fillRect(0, 0, 60, 85); });
    const scan = await P.imagesToPdf([{ bytes: await raw(pic), kind: 'png' }], 'a4', 'portrait', 0);
    await fails(run({}, [new File([scan], 'scan.pdf')]), /holds no text.*scan/); await fails(run({}, [await pdf([[]])]), /holds no text/); await fails(run({}, [new File(['hello'], 'a.pdf')]), /not a PDF/);
    // A page of text and an empty one: the empty one is left out, and the note says so.
    r = await run({ n: 't' }, [await pdf([list, []])]); eq([await back(r), /^1 of 2 pages hold no text/.test(r.note)], [[['Page 1', grid]], true], 'an empty page');
  },
};
