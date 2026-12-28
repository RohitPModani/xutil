// Known answers for the tools that need a canvas or Web Audio. Each function is
// sent as text into the page by browser-check.mjs, so it can use only its arguments.
export default {
  'rotate-flip-image': async ({ run, pixels, at, image, eq }) => {
    const f = await image(20, 10, (g) => { g.fillStyle = '#00f'; g.fillRect(0, 0, 20, 10); g.fillStyle = '#f00'; g.fillRect(0, 0, 5, 5); });
    let p = await pixels((await run({}, [f])).files[0]);
    eq([p.width, p.height], [10, 20], 'turned size'); eq(at(p, 8, 1), [255, 0, 0, 255], 'top right'); eq(at(p, 1, 1), [0, 0, 255, 255], 'top left');
    p = await pixels((await run({ a: 0, h: 1 }, [f])).files[0]); eq(at(p, 18, 1), [255, 0, 0, 255], 'mirrored');
    p = await pixels((await run({ a: 0, v: 1 }, [f])).files[0]); eq(at(p, 1, 8), [255, 0, 0, 255], 'flipped');
    p = await pixels((await run({ a: 45 }, [f])).files[0]); eq([p.width, p.height], [21, 21], '45 degrees'); eq(at(p, 0, 0)[3], 0, 'corner');
    p = await pixels((await run({ a: 10, bg: 'x' }, [f])).files[0]); eq(at(p, 0, 0)[3] > 200 && at(p, p.width - 1, p.height - 1)[3] > 200, true, 'cut corners are filled');
  },
  'image-filter-editor': async ({ run, pixels, at, image, near }) => {
    // Chrome's own CSS filters are the reference.
    const paint = (g) => { ['#c83214', '#1478c8', '#28b43c', '#808080'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 10, 0, 10, 10); }); };
    const f = await image(40, 10, paint);
    for (const [o, css] of [[{ br: 130 }, 'brightness(1.3)'], [{ co: 160 }, 'contrast(1.6)'], [{ sa: 30 }, 'saturate(0.3)'], [{ sa: 200 }, 'saturate(2)'], [{ hu: 90 }, 'hue-rotate(90deg)'], [{ se: 100 }, 'sepia(1)']]) {
      const ref = await pixels(await image(40, 10, (g) => { g.filter = css; paint(g); }));
      const got = await pixels((await run({ br: 100, co: 100, sa: 100, w: 0, ...o }, [f])).files[0]);
      for (const x of [5, 15, 25, 35]) for (const c of [0, 1, 2]) near(at(got, x, 5)[c], at(ref, x, 5)[c], 3, `${css} at ${x} channel ${c}`);
    }
  },
  'grayscale-image': async ({ run, pixels, at, image, eq }) => { const f = await image(4, 4, (g) => { g.fillStyle = '#ff0000'; g.fillRect(0, 0, 4, 4); }); eq(at(await pixels((await run({}, [f])).files[0]), 1, 1), [54, 54, 54, 255]); eq(at(await pixels((await run({ m: 'a' }, [f])).files[0]), 1, 1), [85, 85, 85, 255]); },
  'invert-image-colors': async ({ run, pixels, at, image, eq }) => { const f = await image(4, 4, (g) => { g.fillStyle = '#0a64ff'; g.fillRect(0, 0, 4, 4); }); eq(at(await pixels((await run({}, [f])).files[0]), 1, 1), [245, 155, 0, 255]); eq(at(await pixels((await run({ m: 'l' }, [f])).files[0]), 1, 1), [0, 90, 245, 255]); },
  'blur-image': async ({ run, pixels, at, image, near, eq }) => {
    const paint = (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 80, 80); g.fillStyle = '#000'; g.fillRect(0, 0, 40, 80); };
    const p = await pixels((await run({ r: 5 }, [await image(80, 80, paint)])).files[0]);
    // A step blurred by a Gaussian of sigma 5 is its error function: 0.8413 one sigma past the edge.
    near(at(p, 45, 40)[0], 0.8643 * 255, 8, 'one sigma'); near((at(p, 39, 40)[0] + at(p, 40, 40)[0]) / 2, 127.5, 2, 'edge'); eq(at(p, 0, 0), [0, 0, 0, 255]); eq(at(p, 79, 79), [255, 255, 255, 255]);
  },
  'sharpen-image': async ({ run, pixels, at, image, eq }) => { const p = await pixels((await run({}, [await image(40, 10, (g) => { g.fillStyle = '#646464'; g.fillRect(0, 0, 20, 10); g.fillStyle = '#969696'; g.fillRect(20, 0, 20, 10); })])).files[0]); eq(at(p, 2, 5)[0], 100, 'flat part'); eq(at(p, 19, 5)[0] < 100 && at(p, 20, 5)[0] > 150, true, 'edge'); },
  'pixelate-image': async ({ run, pixels, at, image, eq, near }) => { const f = await image(20, 20, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 20, 20); g.fillStyle = '#fff'; g.fillRect(0, 0, 5, 10); }); let p = await pixels((await run({ s: 10 }, [f])).files[0]); near(at(p, 9, 9)[0], 128, 1); eq(at(p, 12, 3)[0], 0); p = await pixels((await run({ s: 10, w: 'b', x: 50, y: 50, bw: 50, bh: 50 }, [f])).files[0]); eq(at(p, 2, 2)[0], 255, 'outside the box'); },
  'image-dithering': async ({ run, pixels, image, near, eq }) => { const f = await image(64, 64, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 64, 64); }); for (const m of ['floyd', 'bayer']) { const p = await pixels((await run({ m, z: 1 }, [f])).files[0]); const v = [...p.data].filter((_, i) => i % 4 === 0); eq([...new Set(v)].sort(), [0, 255], m); near(v.reduce((a, b) => a + b) / v.length, 128, 8, m); } eq((await pixels((await run({ p: 'own', k: 4 })).files[0])).width, 640); },
  'halftone-generator': async ({ run, pixels, image, near }) => { const f = await image(200, 200, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 200, 200); }); const p = await pixels((await run({ f: '#000000' }, [f])).files[0]); let s = 0; for (let i = 0; i < p.data.length; i += 4) s += p.data[i]; near(s / (p.data.length / 4) / 255, 0.45, 0.08, 'ink covers about half'); },
  'duotone-image': async ({ run, pixels, at, image, eq }) => { const p = await pixels((await run({ d: '#102030', l: '#f0e0d0', c: 100 }, [await image(20, 10, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 10, 10); g.fillStyle = '#fff'; g.fillRect(10, 0, 10, 10); })])).files[0]); eq(at(p, 2, 2), [16, 32, 48, 255]); eq(at(p, 15, 2), [240, 224, 208, 255]); },
  'color-blind-image-simulator': async ({ run, pixels, at, image, eq, near }) => { const f = await image(20, 10, (g) => { g.fillStyle = '#ff0000'; g.fillRect(0, 0, 10, 10); g.fillStyle = '#ffffff'; g.fillRect(10, 0, 10, 10); }); const p = await pixels((await run({}, [f])).files[0]); eq(at(p, 15, 2), [255, 255, 255, 255], 'white stays'); near(at(p, 2, 2)[0], 163, 1); near(at(p, 2, 2)[1], 144, 1); eq(at(p, 2, 2)[2], 0); },
  'remove-image-background-color': async ({ run, pixels, at, image, eq }) => { const f = await image(30, 30, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 30, 30); g.fillStyle = '#f00'; g.fillRect(10, 10, 10, 10); g.fillStyle = '#fff'; g.fillRect(13, 13, 4, 4); }); let p = await pixels((await run({}, [f])).files[0]); eq([at(p, 0, 0)[3], at(p, 11, 11)[3], at(p, 15, 15)[3]], [0, 255, 255]); p = await pixels((await run({ o: '' }, [f])).files[0]); eq(at(p, 15, 15)[3], 0, 'inner white too'); },
  'image-color-replacer': async ({ run, pixels, at, image, eq }) => { const f = await image(20, 10, (g) => { g.fillStyle = '#c0392b'; g.fillRect(0, 0, 10, 10); g.fillStyle = '#00ff00'; g.fillRect(10, 0, 10, 10); }); const p = await pixels((await run({}, [f])).files[0]); eq(at(p, 2, 2), [41, 128, 185, 255]); eq(at(p, 15, 2), [0, 255, 0, 255]); },
  'round-image-corners': async ({ run, pixels, at, eq }) => { let p = await pixels((await run()).files[0]); eq([p.width, p.height, at(p, 0, 0)[3], at(p, 320, 200)[3]], [640, 420, 0, 255]); p = await pixels((await run({ m: 'c', w: 10, c: '#00ff00' })).files[0]); eq([p.width, p.height, at(p, 30, 30)[3]], [420, 420, 0]); eq(at(p, 5, 210), [0, 255, 0, 255], 'border'); },
  'add-border-to-image': async ({ run, pixels, at, eq }) => { let p = await pixels((await run({ i: 2, b: 100 })).files[0]); eq([p.width, p.height], [640 + 52, 420 + 152]); eq(at(p, 1, 1), [255, 255, 255, 255]); eq(at(p, 24, 24), [17, 17, 17, 255]); p = await pixels((await run({ s: 20 })).files[0]); eq(at(p, 0, 0)[3] < 20, true, 'shadow fades out'); },
  'fit-image-to-size': async ({ run, pixels, at, eq }) => { let p = await pixels((await run({ m: 'c', c: '#ff0000' })).files[0]); eq([p.width, p.height, ...at(p, 5, 5)], [1080, 1080, 255, 0, 0, 255]); const r = await run({ m: 'x' }); eq(r.rows[1][1].copy, '34.4', 'cut away'); p = await pixels((await run({ p: 'own', w: 100, h: 50 })).files[0]); eq([p.width, p.height, at(p, 1, 1)[3]], [100, 50, 255]); },
  'image-splitter': async ({ run, pixels, eq, E }) => { const r = await run(); eq(r.files.length, 9); const sizes = await Promise.all(r.files.map(pixels)); eq(sizes.slice(0, 3).reduce((a, p) => a + p.width, 0), 640); eq([0, 3, 6].reduce((a, i) => a + sizes[i].height, 0), 420); eq(r.files[5].name, 'sample-2-3.png'); const q = await pixels((await run({ q: 1 })).files[0]); eq([q.width, q.height], [140, 140]); },
  'image-collage-maker': async ({ run, pixels, at, image, eq }) => { const a = await image(100, 100, (g) => { g.fillStyle = '#f00'; g.fillRect(0, 0, 100, 100); }); const b = await image(200, 100, (g) => { g.fillStyle = '#00f'; g.fillRect(0, 0, 200, 100); }); let p = await pixels((await run({ m: 'r', w: 330, g: 10 }, [a, b])).files[0]); eq([p.width, p.height], [330, 120]); eq([at(p, 50, 50), at(p, 200, 50), at(p, 2, 2)], [[255, 0, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255]]); p = await pixels((await run({ m: 'c', w: 100, g: 0 }, [a, b])).files[0]); eq(p.height, 150); },
  'sprite-sheet-generator': async ({ run, pixels, eq, fails }) => { const r = await run(); const p = await pixels(r.files[0]); eq([p.width, p.height], [4 * 130 - 2, 2 * 86 - 2]); eq(/\.icon-sample-2 \{ width: 128px; height: 84px; background-position: -130px 0; \}/.test(r.text), true, r.text); await fails(run({ p: '1a' }), /prefix/); },
  'image-watermark': async ({ run, pixels, at, image, eq }) => { const f = await image(400, 200, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 400, 200); }); const p = await pixels((await run({ o: 100, z: 10 }, [f, f])).files[1]); let [l, r] = [0, 0]; for (let i = 0; i < p.data.length; i += 4) if (p.data[i] > 200) (i / 4) % 400 > 150 && i / 4 / 400 > 120 ? r++ : l++; eq([l, r > 300], [0, true], 'only bottom right'); },
  'meme-generator': async ({ run, pixels, image, eq }) => { const f = await image(400, 400, (g) => { g.fillStyle = '#00f'; g.fillRect(0, 0, 400, 400); }); const p = await pixels((await run({ t: 'hello', b: '' }, [f])).files[0]); let [a, b] = [0, 0]; for (let i = 0; i < p.data.length; i += 4) if (p.data[i] > 200) i / 4 / 400 < 100 ? a++ : b++; eq([a > 200, b], [true, 0]); },
  'image-to-ascii-art': async ({ run, image, eq }) => { const f = await image(100, 100, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 50, 100); g.fillStyle = '#fff'; g.fillRect(50, 0, 50, 100); }); eq((await run({ w: 10 }, [f])).text.split('\n').map((l) => l.slice(0, 4) + l.length), Array(5).fill('@@@@6')); eq(/^ {4}..@@@@$/.test((await run({ w: 10, i: 1 }, [f])).text.split('\n')[0]), true); eq((await run({ w: 10, r: 'braille' }, [f])).text.split('\n')[0], '⣿⣿⣿⣿⣿⠀⠀⠀⠀⠀'); },
  'image-dpi-changer': async ({ run, pixels, eq }) => { const r = await run(); const b = new DataView(await r.files[0].blob.arrayBuffer()); eq(b.getUint32(41), 11811); eq((await pixels(r.files[0])).width, 640); const again = await run({ d: 72 }, [new File([r.files[0].blob], 'x.png')]); eq(again.table.rows[0][1], 300); },
  'image-to-bmp-converter': async ({ run, pixels, at, image, eq }) => { const f = await image(3, 2, (g) => { g.fillStyle = '#f00'; g.fillRect(0, 0, 1, 1); g.fillStyle = '#00f'; g.fillRect(2, 1, 1, 1); }); const r = await run({ c: '#00ff00' }, [f]); eq(r.files[0].blob.size, 54 + 24); const p = await pixels(r.files[0]); eq([at(p, 0, 0), at(p, 2, 1), at(p, 1, 0)], [[255, 0, 0, 255], [0, 0, 255, 255], [0, 255, 0, 255]]); },
  'gif-maker': async ({ run, at, image, eq, near }) => {
    const colours = ['#ff0000', '#00ff00', '#0000ff'];
    const files = await Promise.all(colours.map((c) => image(30, 20, (g) => { g.fillStyle = c; g.fillRect(0, 0, 30, 20); g.fillStyle = '#fff'; g.fillRect(0, 0, 10, 10); })));
    const r = await run({ w: 60, d: 150 }, files);
    const d = new ImageDecoder({ data: await r.files[0].blob.arrayBuffer(), type: 'image/gif' });
    await d.tracks.ready;
    eq([d.tracks.selectedTrack.frameCount, d.tracks.selectedTrack.repetitionCount === Infinity], [3, true]);
    for (let i = 0; i < 3; i++) { const { image: f } = await d.decode({ frameIndex: i }); eq([f.displayWidth, f.displayHeight, f.duration], [60, 40, 150000]); const c = new OffscreenCanvas(60, 40).getContext('2d'); c.drawImage(f, 0, 0); const p = c.getImageData(0, 0, 60, 40); near(at(p, 50, 30)[i], 255, 3); near(at(p, 50, 30)[(i + 1) % 3], 0, 3); near(at(p, 2, 2)[(i + 1) % 3], 255, 3); }
    // A photo with 256 colours fills the LZW table several times over.
    const big = await run({ w: 640, c: 256 });
    const e = new ImageDecoder({ data: await big.files[0].blob.arrayBuffer(), type: 'image/gif' });
    await e.tracks.ready; const { image: g } = await e.decode({ frameIndex: 0 }); const c = new OffscreenCanvas(640, 420).getContext('2d'); c.drawImage(g, 0, 0); const p = c.getImageData(0, 0, 640, 420); near(at(p, 480, 110)[0], 250, 12, 'sun'); near(at(p, 480, 110)[2], 56, 16, 'sun'); near(at(p, 639, 419)[1], 57, 16, 'last pixel');
  },
  'gif-speed-changer': async ({ run, eq, fails, image, specs }) => { const r = await run(); eq([r.rows[1][1].copy, r.rows[2][1].copy], ['1.6', '0.8']); const d = new ImageDecoder({ data: await r.files[0].blob.arrayBuffer(), type: 'image/gif' }); await d.tracks.ready; eq((await d.decode({ frameIndex: 1 })).image.duration, 200000); await fails(run({}, [await image(5, 5, () => {})]), /not a GIF/); },
  'image-difference-checker': async ({ run, pixels, at, image, eq, fails }) => { const r = await run(); eq(r.rows[1][1], '40 × 30 px at 300, 60'); eq(r.rows[0][1].copy, '0.446'); const p = await pixels(r.files[0]); eq(at(p, 310, 70), [255, 0, 60, 255]); const a = await image(5, 5, () => {}); await fails(run({}, [a, await image(6, 5, () => {})]), /different sizes/); eq((await run({}, [a, a])).tone, 'success'); },
  'normal-map-generator': async ({ run, pixels, at, image, eq }) => { const p = await pixels((await run({ b: 0 }, [await image(40, 40, (g) => { const l = g.createLinearGradient(0, 0, 40, 0); l.addColorStop(0, '#000'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(0, 0, 20, 40); g.fillStyle = '#808080'; g.fillRect(20, 0, 20, 40); })])).files[0]); eq(at(p, 35, 20), [128, 128, 255, 255], 'flat'); eq(at(p, 10, 20)[0] < 118, true, 'rising to the right leans left'); eq([127, 128].includes(at(p, 10, 20)[1]), true, 'no slope up or down'); },
  'hide-text-in-image': async ({ run, specs, pixels, at, eq, fails, image }) => { const t = 'Grüße 👋 '.repeat(200); const r = await run({ t }); const back = await specs['find-hidden-text-in-image'].run({ files: [new File([r.files[0].blob], 'x.png')], n: {}, s: {}, b: {} }).catch((e) => ({ text: e.message })); eq(back.text, t); const [a, b] = [await pixels((await specs['hide-text-in-image'].files.sample())[0]), await pixels(r.files[0])]; eq(a.data.reduce((m, v, i) => Math.max(m, Math.abs(v - b.data[i])), 0), 1); await fails(run({ t }, [await image(20, 20, () => {})]), /can hide/); },
  'find-hidden-text-in-image': async ({ run, eq, image }) => { eq((await run()).text, 'Meet me at the old bridge at noon.'); const r = await run({}, [await image(5, 5, () => {})]); eq([r.text, /No text/.test(r.note)], [undefined, true]); },
  'passport-photo-maker': async ({ run, pixels, eq }) => { let r = await run(); let p = await pixels(r.files[0]); eq([r.rows[0][1], p.width, p.height], [8, 1795, 1205]); r = await run({ q: 'one' }); p = await pixels(r.files[0]); eq([p.width, p.height], [413, 531]); r = await run({ p: '51x51', q: '297x210' }); eq(r.rows[0][1], 15); },
  'image-cropper': async ({ run, pixels, at, image, eq, fails }) => {
    const f = await image(40, 20, (g) => { g.fillStyle = '#00f'; g.fillRect(0, 0, 40, 20); g.fillStyle = '#f00'; g.fillRect(0, 0, 10, 20); g.fillStyle = '#0f0'; g.fillRect(30, 0, 10, 20); });
    let p = await pixels((await run({}, [f])).files[0]); eq([p.width, p.height, at(p, 0, 0), at(p, 19, 19)], [20, 20, [0, 0, 255, 255], [0, 0, 255, 255]], 'middle square');
    p = await pixels((await run({ k: 'l' }, [f])).files[0]); eq([p.width, at(p, 0, 0), at(p, 19, 0)], [20, [255, 0, 0, 255], [0, 0, 255, 255]], 'left');
    p = await pixels((await run({ k: 'r' }, [f])).files[0]); eq(at(p, 19, 19), [0, 255, 0, 255], 'right');
    p = await pixels((await run({ a: '16:9' }, [f])).files[0]); eq([p.width, p.height], [36, 20], '16:9');
    p = await pixels((await run({ a: 'own', aw: 1, ah: 2 }, [f])).files[0]); eq([p.width, p.height], [10, 20], 'own shape');
    const r = await run({ m: 'e', l: 10, t: 2, r: 5, b: 3 }, [f, f]); p = await pixels(r.files[1]);
    eq([r.files.length, p.width, p.height, at(p, 0, 0), at(p, 24, 14), r.table.rows[0]], [2, 25, 15, [0, 0, 255, 255], [0, 255, 0, 255], ['test.png', '40 × 20', '25 × 15']], 'by pixels');
    await fails(run({ m: 'e', l: 30, r: 10 }, [f]), /Nothing of the image/);
  },
  'remove-exif-data': async ({ run, pixels, at, eq, raw, image, specs, fails }) => {
    const segments = (b) => { const m = []; for (let i = 2; b[i] === 0xff && b[i + 1] !== 0xda; i += 2 + ((b[i + 2] << 8) | b[i + 3])) m.push(b[i + 1]); return m; };
    const src = (await specs['remove-exif-data'].files.sample())[0];
    const before = await raw(src);
    let r = await run({}, [src]); const after = await raw(r.files[0]);
    eq([segments(before).includes(0xe1), segments(after).includes(0xe1), before.length - after.length, r.rows[1][1], r.table.rows[0].slice(1)], [true, false, 158, 158, ['removed', 'removed', 'none', 158]], 'jpeg');
    const [a, b] = [await pixels(src), await pixels(r.files[0])]; eq([b.width, b.height, a.data.every((v, i) => v === b.data[i])], [640, 420, true], 'same pixels');
    // A photo that lies on its side keeps only the note saying so, or is drawn upright on request.
    const jp = await raw(await image(20, 10, (g) => { g.fillStyle = '#0f0'; g.fillRect(0, 0, 20, 10); }, 'image/jpeg'));
    const exif = [0xff, 0xe1, 0, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
    const side = new File([jp.slice(0, 2), Uint8Array.from([...exif, 0xff, 0xfe, 0, 5, 104, 105, 33]), jp.slice(2)], 'b.jpg', { type: 'image/jpeg' });
    r = await run({}, [side]); let o = await raw(r.files[0]);
    eq([o.length, segments(o).includes(0xfe), /still show upright/.test(r.note), (await pixels(r.files[0])).width], [jp.length + 36, false, true, 10], 'the note on which way is up stays');
    r = await run({ u: 1 }, [side]); o = await raw(r.files[0]); const t = await pixels(r.files[0]); eq([segments(o).includes(0xe1), t.width, t.height], [false, 10, 20], 'turned upright');
    // PNG: a text chunk goes, and the rest is the same bytes.
    const png = await raw(await image(8, 8, (g) => { g.fillStyle = '#f00'; g.fillRect(0, 0, 8, 8); }));
    const chunk = [0, 0, 0, 9, ...[...'tEXtTitle\0abc'].map((c) => c.charCodeAt(0)), 0, 0, 0, 0];
    r = await run({}, [new File([png.slice(0, 33), Uint8Array.from(chunk), png.slice(33)], 'a.png')]);
    const back = await raw(r.files[0]); eq([back.length, back.every((v, i) => v === png[i]), r.files[0].name, r.rows[1][1]], [png.length, true, 'a-clean.png', 21], 'png');
    // WebP: Chrome writes the extended form with a colour profile. With EXIF and XMP chunks added and flagged, cleaning gives the first file back.
    const w = await raw(await image(8, 8, (g) => { g.fillStyle = '#00f'; g.fillRect(0, 0, 8, 8); }, 'image/webp'));
    const s4 = (s) => [...s].map((c) => c.charCodeAt(0)); const words = (b) => new TextDecoder('latin1').decode(b);
    const ext = Uint8Array.from([...w, ...s4('EXIF'), 3, 0, 0, 0, 1, 2, 3, 0, ...s4('XMP '), 2, 0, 0, 0, 60, 62]); ext[20] |= 0x0c; new DataView(ext.buffer).setUint32(4, ext.length - 8, true);
    r = await run({}, [new File([ext], 'a.webp', { type: 'image/webp' })]); o = await raw(r.files[0]);
    eq([words(w.slice(12, 16)), w[20], o.length, o.every((v, i) => v === w[i]), r.rows[1][1], r.files[0].name], ['VP8X', 0x20, w.length, true, 22, 'a-clean.webp'], 'webp');
    r = await run({ i: 1 }, [new File([ext], 'a.webp', { type: 'image/webp' })]); o = await raw(r.files[0]); const q = await pixels(r.files[0]);
    eq([words(o).includes('ICCP'), o[20], new DataView(o.buffer).getUint32(4, true), q.width, at(q, 4, 4)[2] > 200], [false, 0, o.length - 8, 8, true], 'webp without its colour profile');
    await fails(run({}, [new File(['hello'], 'a.txt')]), /Only JPEG, PNG and WebP/);
  },
  'image-trimmer': async ({ run, pixels, at, image, eq }) => {
    const f = await image(40, 30, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 40, 30); g.fillStyle = '#f00'; g.fillRect(10, 5, 20, 10); });
    let r = await run({ t: 0 }, [f]); let p = await pixels(r.files[0]);
    eq([p.width, p.height, at(p, 0, 0), at(p, 19, 9), r.rows.slice(1).map((x) => String(x[1].copy ?? x[1]))], [20, 10, [255, 0, 0, 255], [255, 0, 0, 255], ['10', '5', '10', '15']], 'white edges');
    p = await pixels((await run({ t: 0, m: 3 }, [f])).files[0]); eq([p.width, p.height, at(p, 2, 2), at(p, 3, 3)], [26, 16, [255, 255, 255, 255], [255, 0, 0, 255]], 'margin');
    p = await pixels((await run({ t: 0, m: 100 }, [f])).files[0]); eq([p.width, p.height], [40, 30], 'the margin stops at the edge');
    p = await pixels((await run({}, [await image(20, 20, (g) => { g.fillStyle = '#00f'; g.fillRect(4, 6, 3, 2); })])).files[0]); eq([p.width, p.height, at(p, 0, 0)], [3, 2, [0, 0, 255, 255]], 'see-through edges');
    const n = await image(20, 20, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 20, 20); g.fillStyle = '#f8f8f8'; g.fillRect(0, 0, 20, 3); g.fillStyle = '#000'; g.fillRect(5, 5, 10, 10); });
    p = await pixels((await run({ t: 0 }, [n])).files[0]); eq([p.width, p.height], [20, 17], 'exact colour only');
    p = await pixels((await run({ t: 5 }, [n])).files[0]); eq([p.width, p.height], [10, 10], 'tolerance');
    r = await run({}, [await image(10, 10, (g) => { g.fillStyle = '#123456'; g.fillRect(0, 0, 10, 10); })]); p = await pixels(r.files[0]); eq([p.width, p.height, /nothing to trim/.test(r.note)], [10, 10, true], 'one colour');
    p = await pixels((await run()).files[0]); eq([p.width, p.height], [640, 420], 'sample');
  },
  'screenshot-beautifier': async ({ run, pixels, at, image, eq, near }) => {
    const f = await image(200, 100, (g) => { g.fillStyle = '#f00'; g.fillRect(0, 0, 200, 100); });
    const plain = { bg: 'c', c: '#0000ff', p: 10, r: 0, s: 0 };
    let p = await pixels((await run({ ...plain, w: '' }, [f])).files[0]);
    eq([p.width, p.height, at(p, 0, 0), at(p, 19, 19), at(p, 20, 20), at(p, 219, 119), at(p, 220, 120)], [240, 140, [0, 0, 255, 255], [0, 0, 255, 255], [255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]], 'the screenshot keeps its pixels');
    p = await pixels((await run({ ...plain, r: 16 }, [f])).files[0]);
    eq([p.width, p.height, at(p, 20, 20), at(p, 120, 32), at(p, 120, 46), at(p, 120, 140)], [240, 164, [0, 0, 255, 255], [235, 235, 237, 255], [255, 0, 0, 255], [255, 0, 0, 255]], 'window bar and round corners');
    near(at(p, 34, 32)[1], 95, 8, 'first dot is red');
    p = await pixels((await run({ ...plain, s: 100, w: '' }, [f])).files[0]); eq([at(p, 120, 123)[2] < 235, at(p, 2, 2)[2] > 250], [true, true], 'shadow under the card only');
    p = await pixels((await run()).files[0]); eq([p.width, p.height], [742, 548], 'sample'); near(at(p, 0, 0)[1], 154, 3, 'gradient starts');
  },
  'social-media-image-resizer': async ({ run, pixels, at, image, eq, fails }) => {
    const f = await image(200, 100, (g) => { g.fillStyle = '#f00'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#00f'; g.fillRect(100, 0, 100, 100); });
    const off = { ig: '', ip: '', is: '', x: '', fb: '', li: '', yt: '', pin: '', og: '' };
    let r = await run({ ...off, ig: 1, is: 1, yt: 1 }, [f]); const got = await Promise.all(r.files.map(pixels));
    eq([r.files.map((x) => x.name), got.map((p) => [p.width, p.height])], [['test-instagram-post-1080x1080.png', 'test-instagram-story-1080x1920.png', 'test-youtube-thumbnail-1280x720.png'], [[1080, 1080], [1080, 1920], [1280, 720]]]);
    eq([at(got[0], 100, 540), at(got[0], 980, 540), at(got[0], 100, 5)], [[255, 0, 0, 255], [0, 0, 255, 255], [255, 0, 0, 255]], 'filled from the middle');
    r = await run({ ...off, ig: 1, m: 'c', c: '#00ff00' }, [f]); const p = await pixels(r.files[0]);
    eq([at(p, 540, 100), at(p, 100, 540), at(p, 980, 540), at(p, 540, 1000)], [[0, 255, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255], [0, 255, 0, 255]], 'whole picture on a colour');
    r = await run({ ...off, fb: 1, og: 1 }, [f]); eq(r.files.map((x) => x.name), ['test-facebook-post-1200x630.png', 'test-open-graph-1200x630.png'], 'same size, two names');
    eq((await run()).files.length, 4, 'sample'); await fails(run(off), /at least one size/);
  },
  'image-opacity-changer': async ({ run, pixels, at, image, eq, near }) => {
    const f = await image(4, 4, (g) => { g.fillStyle = '#ff0000'; g.fillRect(0, 0, 4, 2); g.fillStyle = 'rgb(0 0 255 / 0.5)'; g.fillRect(0, 2, 4, 2); });
    const r = await run({ o: 50 }, [f]); let p = await pixels(r.files[0]);
    eq([at(p, 1, 0), r.files[0].name, r.files[0].blob.type], [[255, 0, 0, 128], 'test-50pct.png', 'image/png']); near(at(p, 1, 3)[3], 64, 1, 'half of half'); near(at(p, 1, 3)[2], 255, 2, 'colour stays');
    eq([at(await pixels((await run({ o: 100 }, [f])).files[0]), 1, 0), at(await pixels((await run({ o: 0 }, [f])).files[0]), 1, 0)[3]], [[255, 0, 0, 255], 0], '100 and 0');
    p = await pixels((await run({ o: 25, fmt: 'image/webp' }, [f])).files[0]); near(at(p, 1, 0)[3], 64, 1, 'webp');
  },
  'image-histogram': async ({ run, image, eq, fails }) => {
    const flat = (c) => image(10, 10, (g) => { g.fillStyle = c; g.fillRect(0, 0, 10, 10); });
    const read = (r) => r.rows.map((x) => (x[1].copy === undefined ? x[1] : Number(x[1].copy)));
    let r = await run({}, [await image(10, 10, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 5, 10); g.fillStyle = '#fff'; g.fillRect(5, 0, 5, 10); })]);
    eq([read(r), r.svg.startsWith('<svg xmlns'), r.svg.split('<path ').length - 1], [['Balanced', 127.5, 50, 50], true, 5], 'half black, half white');
    // One grey: all four curves peak at bin 32, which is drawn at x = 65.
    r = await run({}, [await flat('#202020')]); eq([read(r), r.svg.split('L65,4.0').length - 1], [['Underexposed', 32, 0, 0], 4], 'dark');
    r = await run({}, [await flat('#f0f0f0')]); eq(read(r), ['Overexposed', 240, 0, 0], 'light');
    // Pure red has a brightness of 0.2126 × 255 = 54.2, which falls in bin 54.
    r = await run({}, [await flat('#ff0000')]); eq([read(r)[1], r.svg.split('L109,4.0').length - 1], [54, 1], 'red');
    eq((await run()).rows.length, 4, 'sample'); await fails(run({}, [await image(4, 4, () => {})]), /see-through/);
  },
  'photo-to-sketch': async ({ run, pixels, at, image, eq, near }) => {
    let p = await pixels((await run({}, [await image(30, 30, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 30, 30); })])).files[0]); eq([at(p, 0, 0), at(p, 15, 15)], [[255, 255, 255, 255], [255, 255, 255, 255]], 'even areas turn to paper');
    const edge = (a, b) => image(60, 10, (g) => { g.fillStyle = a; g.fillRect(0, 0, 30, 10); g.fillStyle = b; g.fillRect(30, 0, 30, 10); });
    const f = await edge('#404040', '#c0c0c0');
    p = await pixels((await run({ r: 2, d: 0 }, [f])).files[0]); eq([at(p, 2, 5)[0], at(p, 57, 5)[0], at(p, 30, 5)[0]], [255, 255, 255], 'white away from the edge and on its light side');
    // Half a pixel from the edge a Gaussian of sigma 2 gives 64 + 128 × 0.4013 = 115.4, and 64 ÷ 115.4 = 0.555.
    near(at(p, 29, 5)[0], 141, 10, 'colour dodge at the edge');
    const dark = await pixels((await run({ r: 2, d: 50 }, [f])).files[0]); near(at(dark, 29, 5)[0], 255 * 0.555 ** 2, 10, 'darkness squares it'); eq(at(dark, 29, 5)[0] === at(dark, 29, 5)[2], true, 'grey');
    p = await pixels((await run({ r: 2, c: 1 }, [await edge('#800000', '#ffc0c0')])).files[0]); eq([at(p, 29, 5)[0] > at(p, 29, 5)[1] + 20, at(p, 2, 5)], [true, [255, 255, 255, 255]], 'colour pencils');
  },
  'image-vignette': async ({ run, pixels, at, image, eq, near }) => {
    const f = await image(100, 100, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 100, 100); });
    let p = await pixels((await run({ a: 100 }, [f])).files[0]);
    eq([at(p, 50, 50), at(p, 30, 50), at(p, 0, 0)[0] <= 2], [[128, 128, 128, 255], [128, 128, 128, 255], true], 'middle untouched, corner black');
    // (12, 12) is three quarters of the way to the corner: half way through the fall-off, so half the amount.
    near(at(p, 12, 12)[0], 64, 1, 'half way');
    p = await pixels((await run({ a: 100, m: 'l' }, [f])).files[0]); eq([at(p, 50, 50)[0], at(p, 0, 0)[0] >= 253], [128, true], 'lighter'); near(at(p, 12, 12)[0], 191.5, 1, 'lighter half way');
    p = await pixels((await run({ a: 100, f: 0 }, [f])).files[0]); eq([at(p, 12, 12)[0], at(p, 30, 50)[0]], [0, 128], 'hard edge');
    eq(at(await pixels((await run({ a: 0 }, [f])).files[0]), 0, 0), [128, 128, 128, 255], 'amount 0');
  },
  'image-noise': async ({ run, pixels, image, eq, near }) => {
    const f = await image(64, 64, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 64, 64); });
    const get = async (o) => [...(await pixels((await run(o, [f])).files[0])).data];
    const [a, b, c] = [await get({ s: 7 }), await get({ s: 7 }), await get({ s: 8 })];
    eq([a.join() === b.join(), a.join() === c.join()], [true, false], 'the seed decides');
    const red = a.filter((_, i) => i % 4 === 0); const mean = red.reduce((x, y) => x + y) / red.length; const sd = Math.sqrt(red.reduce((x, y) => x + (y - mean) ** 2, 0) / red.length);
    // The sum of two even random numbers is triangular: its spread is the width ÷ √6.
    near(mean, 128, 3, 'mean'); near(sd, (20 * 2.55) / Math.sqrt(6), 2.5, 'spread');
    eq([a.every((v, i) => i % 4 !== 0 || (v === a[i + 1] && v === a[i + 2])), a.every((v, i) => i % 4 !== 3 || v === 255)], [true, true], 'grey grain, nothing see-through');
    const col = await get({ m: 'c', s: 7 }); eq(col.some((v, i) => i % 4 === 0 && v !== col[i + 1]), true, 'colour noise');
    eq((await get({ a: 0 })).every((v, i) => i % 4 === 3 || v === 128), true, 'amount 0');
  },
  'gif-frame-extractor': async ({ run, pixels, at, image, eq, near, specs, fails }) => {
    const files = await Promise.all(['#ff0000', '#00ff00', '#0000ff'].map((c) => image(30, 20, (g) => { g.fillStyle = c; g.fillRect(0, 0, 30, 20); g.fillStyle = '#fff'; g.fillRect(0, 0, 10, 10); })));
    const gif = await specs['gif-maker'].run({ files, n: { d: 150, w: 60, c: 16 }, s: {}, b: { l: true } });
    const r = await run({}, [new File([gif.files[0].blob], 'anim.gif', { type: 'image/gif' })]);
    eq([r.files.map((f) => f.name), r.table.rows, r.rows[0][1], r.rows[1][1]], [['anim-frame-001.png', 'anim-frame-002.png', 'anim-frame-003.png'], [[1, 150], [2, 150], [3, 150]], 3, '60 × 40 px']);
    for (let i = 0; i < 3; i++) { const p = await pixels(r.files[i]); eq([p.width, p.height], [60, 40]); near(at(p, 50, 30)[i], 255, 3, 'colour of picture ' + i); near(at(p, 50, 30)[(i + 1) % 3], 0, 3); near(at(p, 2, 2)[(i + 1) % 3], 255, 3, 'white corner'); }
    eq((await run()).files.length, 4, 'sample'); await fails(run({}, [files[0]]), /not a GIF/);
  },
  'compress-image-to-size': async ({ run, pixels, image, eq, near }) => {
    // Noise does not compress well, so a small target forces the picture itself to shrink.
    const f = await image(800, 600, (g) => { for (let y = 0; y < 600; y += 4) for (let x = 0; x < 800; x += 4) { g.fillStyle = `rgb(${Math.random() * 255} ${Math.random() * 255} ${Math.random() * 255})`; g.fillRect(x, y, 4, 4); } });
    for (const [o, limit, scaled] of [[{ k: '200' }, 200000, false], [{ k: '100' }, 100000, null], [{ k: '20' }, 20000, null], [{ k: 'own', kb: 5 }, 5000, true], [{ k: 'own', kb: 5, u: '1024' }, 5120, true], [{ k: '50', fmt: 'image/webp' }, 50000, null]]) {
      const r = await run(o, [f]);
      const size = r.files[0].blob.size;
      eq([size <= limit, size > limit * 0.6], [true, true], `limit ${limit}, got ${size}`);
      const p = await pixels(r.files[0]);
      if (scaled !== null) eq(p.width < 800, scaled, `made smaller for ${limit}: ${p.width}`);
      near(p.width / p.height, 4 / 3, 0.05, 'shape kept');
    }
    const small = await image(10, 10, (g) => { g.fillStyle = '#f00'; g.fillRect(0, 0, 10, 10); });
    const r = await run({}, [small, f]);
    eq([r.files[0].blob.size, r.files[0].name, r.files[1].blob.size <= 100000, r.files[1].blob.type], [small.size, 'test.png', true, 'image/jpeg'], 'a file that fits is untouched');
  },
  'add-text-to-image': async ({ run, pixels, at, image, eq, near }) => {
    const f = await image(400, 400, (g) => { g.fillStyle = '#00f'; g.fillRect(0, 0, 400, 400); });
    // Where the white of the text lies.
    const white = async (o) => { const p = await pixels((await run({ k: 'n', ...o }, [f])).files[0]); const b = { n: 0, x0: 400, x1: 0, y0: 400, y1: 0 }; for (let i = 0; i < p.data.length; i += 4) if (p.data[i] > 200) { const [x, y] = [(i / 4) % 400, Math.floor(i / 4 / 400)]; b.n++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); } return b; };
    let b = await white({ t: 'hello', m: 'tl' }); eq([b.n > 100, b.x0 >= 14, b.x1 < 200, b.y1 < 80], [true, true, true, true], 'top left ' + JSON.stringify(b));
    b = await white({ t: 'hello', m: 'br' }); eq([b.n > 100, b.x0 > 200, b.x1 <= 386, b.y0 > 320], [true, true, true, true], 'bottom right ' + JSON.stringify(b));
    b = await white({ t: 'hello', m: 'mc' }); near((b.x0 + b.x1) / 2, 200, 6, 'centred across'); near((b.y0 + b.y1) / 2, 200, 12, 'centred down');
    b = await white({ t: 'aaaa bbbb cccc dddd', m: 'tl', z: 20 }); eq([b.x1 <= 386, b.y1 - b.y0 > 200], [true, true], 'long text wraps ' + JSON.stringify(b));
    let p = await pixels((await run({ t: 'hi', m: 'bc', k: 'b', o: '#ff0000' }, [f])).files[0]);
    near(at(p, 3, 367)[0], 140, 6, 'the band reaches the edge'); eq(at(p, 3, 3), [0, 0, 255, 255], 'outside the band');
    p = await pixels((await run({ t: 'hello', k: 'o' }, [f])).files[0]); let dark = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i] < 40 && p.data[i + 2] < 40) dark++; eq(dark > 50, true, 'outline');
    eq(!!(await run({ t: ' ' }, [f])).note, true, 'empty text');
  },
  'image-channel-splitter': async ({ run, pixels, at, image, eq }) => {
    const red = await image(4, 4, (g) => { g.fillStyle = '#ff0000'; g.fillRect(0, 0, 4, 4); });
    let r = await run({}, [red]);
    eq(r.files.map((f) => f.name), ['test-red.png', 'test-green.png', 'test-blue.png']);
    eq([at(await pixels(r.files[0]), 1, 1), at(await pixels(r.files[1]), 1, 1), at(await pixels(r.files[2]), 1, 1)], [[255, 255, 255, 255], [0, 0, 0, 255], [0, 0, 0, 255]]);
    r = await run({ c: 1 }, [red]); eq(at(await pixels(r.files[0]), 1, 1), [255, 0, 0, 255], 'tinted');
    // The right half is left see-through.
    r = await run({}, [await image(4, 4, (g) => { g.fillStyle = '#204080'; g.fillRect(0, 0, 2, 4); })]); eq(r.files.length, 4, 'alpha file');
    const [R, G, B, A] = await Promise.all(r.files.map(pixels));
    eq([at(R, 0, 0), at(G, 0, 0), at(B, 0, 0), at(A, 0, 0), at(A, 3, 0)], [[32, 32, 32, 255], [64, 64, 64, 255], [128, 128, 128, 255], [255, 255, 255, 255], [0, 0, 0, 255]]);
  },
  'image-edge-detector': async ({ run, pixels, at, image, eq, near }) => {
    const f = await image(40, 40, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 20, 40); g.fillStyle = '#fff'; g.fillRect(20, 0, 20, 40); });
    // Sobel across a full step is 4 × 255, shown as white; flat parts and the frame are black.
    let p = await pixels((await run({ r: 0, t: 0 }, [f])).files[0]);
    eq([at(p, 19, 20), at(p, 20, 20), at(p, 5, 20), at(p, 35, 0)], [[255, 255, 255, 255], [255, 255, 255, 255], [0, 0, 0, 255], [0, 0, 0, 255]]);
    p = await pixels((await run({ r: 0, t: 0, m: 'b' }, [f])).files[0]); eq([at(p, 19, 20), at(p, 5, 20)], [[0, 0, 0, 255], [255, 255, 255, 255]], 'black on white');
    const faint = await image(40, 40, (g) => { g.fillStyle = '#646464'; g.fillRect(0, 0, 20, 40); g.fillStyle = '#787878'; g.fillRect(20, 0, 20, 40); });
    p = await pixels((await run({ r: 0, t: 5 }, [faint])).files[0]); near(at(p, 19, 20)[0], 20, 1, 'a step of 20');
    p = await pixels((await run({ r: 0, t: 15 }, [faint])).files[0]); eq(at(p, 19, 20)[0], 0, 'under the threshold');
    p = await pixels((await run({ r: 0, t: 5, h: 1 }, [faint])).files[0]); eq(at(p, 19, 20)[0], 255, 'pure black and white');
    p = await pixels((await run({ r: 3, t: 0 }, [f])).files[0]); eq(at(p, 19, 20)[0] < 200 && at(p, 14, 20)[0] > 5, true, 'blur spreads the edge');
  },

  /* ---- Audio ---- */
  'audio-trimmer': async ({ run, hear, sound, eq, near, fails }) => {
    const f = sound(4, (t) => (t < 2 ? 0.25 : 0.5));
    let a = await hear((await run({ a: 1, b: 3 }, [f])).files[0]); eq([a.n, a.rate], [88200, 44100]); near(a.ch[0][10], 0.25, 1e-3); near(a.ch[0][60000], 0.5, 1e-3);
    a = await hear((await run({ a: 1, b: 2, m: 'x' }, [f])).files[0]); eq(a.n, 132300); near(a.ch[0][50000], 0.5, 1e-3);
    a = await hear((await run({ a: 2, i: 0.5, o: 0.5 }, [f])).files[0]); eq(a.ch[0][0], 0); near(a.ch[0][11025], 0.5 * Math.SQRT1_2, 2e-3); near(a.ch[0][a.n - 1], 0, 1e-3);
    await fails(run({ a: 5 }, [f]), /only 0:04\.00/); await fails(run({ a: 3, b: 2 }, [f]), /after the start/);
  },
  'audio-to-wav-converter': async ({ run, hear, sound, sine, tone, eq, near }) => { const f = sound(2, sine(440), 44100, 2); for (const b of [16, 24, 32]) { const a = await hear((await run({ bits: b }, [f])).files[0]); eq([a.n, a.ch.length], [88200, 2]); near(a.ch[1][25], 0.5 * Math.sin((2 * Math.PI * 440 * 25) / 44100), 1e-4, b + ' bit'); } const a = await hear((await run({ r: 16000, c: 1 }, [f])).files[0]); eq([a.rate, a.n, a.ch.length], [16000, 32000, 1]); near(tone(a.ch[0], 16000), 440, 0.5); },
  'audio-reverser': async ({ run, hear, sound, eq, near }) => { const a = await hear((await run({}, [sound(1, (t) => t * 0.9)])).files[0]); eq(a.n, 44100); near(a.ch[0][0], 0.9, 1e-3); near(a.ch[0][44099], 0, 1e-3); },
  'audio-speed-changer': async ({ run, hear, sound, sine, tone, near }) => { const f = sound(3, sine(440)); for (const k of [0.5, 0.8, 1.25, 2]) { let a = await hear((await run({ k }, [f])).files[0]); near(a.n / 44100, 3 / k, 0.01, 'length ' + k); near(tone(a.ch[0].subarray(5000, a.n - 5000), 44100), 440, 3, 'pitch ' + k); near(Math.max(...a.ch[0].subarray(5000, 30000)), 0.5, 0.06, 'level ' + k); a = await hear((await run({ k, m: 'c' }, [f])).files[0]); near(tone(a.ch[0], 44100), 440 * k, 2, 'tape ' + k); } },
  'pitch-shifter': async ({ run, hear, sound, sine, tone, near }) => { for (const [p, c] of [[12, 0], [-5, 0], [0, -32]]) { const a = await hear((await run({ p, c }, [sound(3, sine(440))])).files[0]); near(a.n / 44100, 3, 0.02); near(tone(a.ch[0].subarray(6000, a.n - 6000), 44100), 440 * 2 ** ((p + c / 100) / 12), 4, p + ''); } },
  'volume-booster': async ({ run, hear, sound, sine, near, eq, fails }) => { const f = sound(1, sine(440, 0.1)); let r = await run({}, [f]); near(Math.max(...(await hear(r.files[0])).ch[0]), 0.985, 2e-3); r = await run({ m: 'g', g: 6.0206 }, [f]); near(Math.max(...(await hear(r.files[0])).ch[0]), 0.2, 1e-3); r = await run({ m: 'l', t: -20 }, [f]); eq(r.rows[4][1].copy, '-20'); r = await run({ m: 'g', g: 40 }, [f]); near(Math.max(...(await hear(r.files[0])).ch[0]), 1, 1e-3); eq(Boolean(r.note), true); await fails(run({}, [sound(1, () => 0)]), /silent/); },
  'audio-fade-tool': async ({ run, hear, sound, near }) => { const a = await hear((await run({ i: 1, o: 1, c: 'line' }, [sound(4, () => 0.8)])).files[0]); near(a.ch[0][22050], 0.4, 1e-3); near(a.ch[0][88200], 0.8, 1e-3); near(a.ch[0][a.n - 22050], 0.4, 1e-3); },
  'audio-joiner': async ({ run, hear, sound, sine, eq, near }) => { const [a, b] = [sound(1, () => 0.5), sound(1, sine(440, 0.3), 22050)]; let r = await hear((await run({ g: 0.5 }, [a, b])).files[0]); eq([r.rate, r.n], [44100, 44100 * 2 + 22050]); near(r.ch[0][44100 + 100], 0, 1e-4); r = await hear((await run({ g: -0.5 }, [a, a])).files[0]); eq(r.n, 66150); near(r.ch[0][33075], 0.5 * Math.SQRT2, 5e-3, 'equal power in the middle'); },
  'audio-loop-maker': async ({ run, hear, sound, eq, near }) => { const a = await hear((await run({ k: 3 }, [sound(1, (t) => t / 2)])).files[0]); eq(a.n, 132300); near(a.ch[0][44100 + 22050], 0.25, 1e-3); },
  'silence-remover': async ({ run, hear, sound, sine, near, eq, fails }) => { const f = sound(6, (t) => (t % 3 < 1 ? sine(300)(t) : 0)); const r = await run({}, [f]); const a = await hear(r.files[0]); near(a.n / 44100, 2.3, 0.03); eq(r.rows.at(-1)[1], 2); await fails(run({ l: -5 }, [sound(1, () => 0.001)]), /quieter/); },
  'stereo-to-mono-converter': async ({ run, hear, sound, near, eq }) => { const f = sound(1, (_, c) => (c ? 0.2 : 0.6), 44100, 2); for (const [m, w] of [['a', 0.4], ['l', 0.6], ['r', 0.2], ['d', 0.2]]) { const a = await hear((await run({ m }, [f])).files[0]); eq(a.ch.length, 1); near(a.ch[0][500], w, 1e-3, m); } },
  'audio-channel-splitter': async ({ run, hear, sound, near, eq, fails }) => { const r = await run({}, [sound(1, (_, c) => (c ? 0.2 : 0.6), 44100, 2)]); eq(r.files.map((f) => f.name), ['test-left.wav', 'test-right.wav']); near((await hear(r.files[1])).ch[0][9], 0.2, 1e-3); await fails(run({}, [sound(1, () => 0.1)]), /only one channel/); },
  'audio-equalizer': async ({ run, hear, sound, sine, near }) => {
    // The browser's own BiquadFilterNode is the reference.
    const level = (x) => { let m = 0; for (let i = 22050; i < 44100; i++) m = Math.max(m, Math.abs(x[i])); return m; };
    const zero = { b: 0, l: 0, m: 0, t: 0, hp: 0, lp: 0 };
    for (const [o, type, hz, g, q] of [[{ b: 6 }, 'lowshelf', 120, 6], [{ l: -9 }, 'peaking', 400, -9, 0.9], [{ m: 8 }, 'peaking', 2500, 8, 0.9], [{ t: -12 }, 'highshelf', 8000, -12], [{ hp: 200 }, 'highpass', 200, 0, 20 * Math.log10(Math.SQRT1_2)], [{ lp: 1000 }, 'lowpass', 1000, 0, 20 * Math.log10(Math.SQRT1_2)]])
      for (const f of [60, 400, 3000, 12000]) {
        const c = new OfflineAudioContext(1, 44100, 44100); const osc = new OscillatorNode(c, { frequency: f }); const vol = new GainNode(c, { gain: 0.1 }); const eq = new BiquadFilterNode(c, { type, frequency: hz, gain: g, ...(q === undefined ? {} : { Q: q }) }); osc.connect(vol).connect(eq).connect(c.destination); osc.start();
        const want = level((await c.startRendering()).getChannelData(0)); const got = level((await hear((await run({ ...zero, ...o }, [sound(1, sine(f, 0.1))])).files[0])).ch[0]);
        near(20 * Math.log10(got + 1e-4), 20 * Math.log10(want + 1e-4), 0.3, `${type} at ${f} Hz`);
      }
  },
  'echo-reverb-generator': async ({ run, hear, sound, near, eq }) => { const click = sound(1, (t) => (t < 0.001 ? 0.9 : 0)); let a = await hear((await run({ m: 'e', d: 0.25, t: 1.5, w: 100 }, [click])).files[0]); eq(a.n, Math.round(2.5 * 44100)); const at = (s) => Math.max(...a.ch[0].subarray(s * 44100 - 5, s * 44100 + 50)); near(at(0.5) / at(0.25), 0.001 ** (0.25 / 1.5), 0.02, 'each echo falls by the same ratio'); near(at(0.35), 0, 1e-3, 'nothing between'); a = await hear((await run({ t: 1, w: 100 }, [click])).files[0]); const e = (s) => { let t = 0; for (let i = s * 44100; i < (s + 0.1) * 44100; i++) t += a.ch[0][Math.round(i)] ** 2; return 10 * Math.log10(t + 1e-20); }; eq(e(0.1) - e(0.8) > 25, true, 'reverb dies away ' + (e(0.1) - e(0.8))); },
  'bpm-detector': async ({ run, sound, near, fails }) => { near(Number((await run()).rows[0][1].copy), 120, 0.3); for (const bpm of [72, 95, 128, 150.5]) { let s = 1; const f = sound(20, (t) => { const b = t % (60 / bpm); s = (s * 16807) % 2147483647; return b < 0.08 ? (s / 1073741823 - 1) * 0.6 * Math.exp(-b * 50) : 0; }, 22050); const got = Number((await run({}, [f])).rows[0][1].copy); near(Math.min(...[1, 2, 0.5].map((k) => Math.abs(got * k - bpm))), 0, 0.5, bpm + ' BPM gave ' + got); } await fails(run({}, [sound(10, () => 0)]), /No steady beat/); },
  'waveform-generator': async ({ run, sound, eq }) => { const r = await run({ w: 60, h: 100 }, [sound(1, (t) => (t < 0.5 ? 0.4 : 0.8))]); const h = [...r.svg.matchAll(/height="([\d.]+)" rx/g)].map((m) => Number(m[1])); eq(h, [46, 46, 46, 46, 46, 92, 92, 92, 92, 92]); },
  'spectrogram-generator': async ({ run, sound, sine, near, pixels }) => { const r = await run({ y: 'lin', m: 2000 }, [sound(2, sine(1000))]); near(Number(r.rows[1][1].copy), 1000, 22); const p = await pixels(r.files[0]); let [row, best] = [0, -1]; for (let y = 0; y < p.height; y++) { const i = (y * p.width + 500) * 4; const v = p.data[i] + p.data[i + 1] + p.data[i + 2]; if (v > best) [best, row] = [v, y]; } near(row, 200, 6, 'the line sits half way up'); },
  'audio-analyzer': async ({ run, sound, sine, eq }) => { const r = await run({}, [sound(2, sine(441, 0.5))]); const v = Object.fromEntries(r.rows); eq([v.Length, v.Channels, v['Loudest point'].copy, v['Average level'].copy, v['Cut-off peaks']], ['0:02.00', 'Mono', '-6.02', '-9.03', 0]); eq((await run({}, [sound(1, () => 1)])).rows[5][1], 44099); },

  /* ---- PDF, read back with poppler ---- */
  'pdf-to-word': async ({ run, eq, image, P, fails }) => {
    const D = await import('/src/specs/documents.ts');
    const look = async (r) => { const z = await D.unzip(new File([r.files[0].blob], 'a.docx'), 'Word file'); return [Object.keys(z).sort(), D.all(D.xml(z['word/document.xml']), 'p').map((p) => [D.attr(D.all(p, 'pStyle')[0] ?? p, 'val'), p.textContent, D.all(p, 'i').length, D.all(p, 'pageBreakBefore').length])]; };
    let r = await run(); const [parts, ps] = await look(r);
    eq(parts, ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml']);
    eq(ps, [['Heading1', 'Quarterly Report', 0, 0], ['', 'Sales went up in every region this year. The northern branches did best, with new shops in three towns and a better web shop.', 0, 0], ['', 'Costs stayed level. Rent rose a little, while transport became cheaper after the summer.', 0, 0], ['Heading2', 'Outlook', 0, 0], ['', 'We expect the same growth next year.', 0, 0], ['', 'Figures are not yet audited.', 1, 0], ['Heading2', 'Notes', 0, 1], ['', 'Prices are in euros. Café tables seat four.', 0, 0]]);
    eq(r.rows.slice(0, 2).map((x) => x[1]), [2, 8]);
    const md = await D.default['docx-to-text'].run({ files: [new File([r.files[0].blob], 'a.docx')], s: { f: 'md' }, n: {}, b: {} }); eq(md.text.startsWith('# Quarterly Report\n\nSales went up in every region'), true, 'another reader opens it');
    r = await run({ b: '' }); eq((await look(r))[1].map((p) => p[3]).join(''), '00000000', 'no page breaks');
    const pic = await image(60, 85, (g) => { g.fillStyle = '#c8283c'; g.fillRect(0, 0, 60, 85); });
    await fails(run({}, [new File([await P.imagesToPdf([{ bytes: new Uint8Array(await pic.arrayBuffer()), kind: 'png' }], 'a4', 'portrait', 0)], 'scan.pdf')]), /scan/); await fails(run({}, [new File(['hello'], 'a.pdf')]), /not a PDF/);
  },
  'word-to-pdf': async ({ run, read, eq, near, pack, fails }) => {
    let r = await run(); let p = await read(r.files[0]); const ws = p[0].words; const w = (t) => ws.find((x) => x.t === t); const h = (x) => x.y1 - x.y;
    eq([p.length, r.rows[0][1], r.rows[1][1]], [1, 1, 35]);
    eq(ws.filter((x) => Math.abs(x.y - w('opens').y) < 2).sort((a, b) => a.x - b.x).map((x) => x.t).join(' '), 'The new shop opens in March, and the web shop follows in summer.', 'bold and italic runs stay in line');
    eq([h(w('Project')) > h(w('opens')) * 1.5, h(w('Steps')) > h(w('opens')) * 1.2], [true, true], 'headings are larger');
    eq([ws.filter((x) => x.t === '•').length, ...['Shelves', 'Lamps'].map((t) => ws.some((x) => x.t === '•' && Math.abs(x.y - w(t).y) < 2 && x.x < w(t).x))], [2, true, true], 'bullets');
    eq([['1.', 'Sign'], ['2.', 'Paint'], ['3.', 'Open']].map(([n, t]) => Math.abs(w(n).y - w(t).y) < 2 && w(n).x < w(t).x), [true, true, true], 'numbers');
    const col = (595.28 - 2 * 25 * 72 / 25.4) / 2; for (const [a, b] of [['Month', 'Cost'], ['April', '800']]) { near(w(b).x - w(a).x, col, 0.5, 'table column'); near(w(b).y, w(a).y, 0.5, 'table row'); } near(w('1200').x - w('Month').x, col, 0.5);
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'; const doc = (body) => pack({ 'word/document.xml': `<w:document ${W}><w:body>${body}</w:body></w:document>` }, 'b.docx');
    p = await read((await run({ s: 'letter' }, [await doc('<w:p><w:r><w:t>First</w:t></w:r></w:p><w:p><w:r><w:br w:type="page"/><w:t>Second</w:t></w:r></w:p><w:p><w:pPr><w:pageBreakBefore/></w:pPr><w:r><w:t>Third</w:t></w:r></w:p>')])).files[0]);
    eq([p.length, p.map((q) => q.text)], [3, ['First', 'Second', 'Third']], 'page breaks'); near(p[0].w, 612, 0.1);
    p = await read((await run({}, [await doc(Array.from({ length: 300 }, (_, i) => `<w:p><w:r><w:t>para${i} &amp; more</w:t></w:r></w:p>`).join(''))])).files[0]);
    eq([p.length > 3, p.flatMap((q) => q.words.map((x) => x.t)).filter((t) => /^para/.test(t)).join(), p.every((q) => q.words.every((x) => x.y >= 70 && x.y1 <= q.h - 70 && x.x >= 70))], [true, Array.from({ length: 300 }, (_, i) => 'para' + i).join(), true], 'long documents keep every paragraph inside the margins');
    await fails(run({}, [new File([Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1])], 'old.doc')]), /\.docx first/); await fails(run({}, [new File(['hello'], 'a.docx')]), /./);
  },
  'pdf-to-text': async ({ run, eq, image, P, fails }) => {
    let r = await run();
    eq(r.text, 'Quarterly Report\n\nSales went up in every region this year. The northern branches did best, with new shops in three towns and a better web shop.\n\nCosts stayed level. Rent rose a little, while transport became cheaper after the summer.\n\nOutlook\n\nWe expect the same growth next year.\n\nFigures are not yet audited.\n\nNotes\n\nPrices are in euros. Café tables seat four.\n');
    eq(r.rows.map((x) => x[1]), [2, r.text.match(/[\p{L}\p{N}]+/gu).length, r.text.length - 8]);
    r = await run({ m: 'l', s: 1 });
    eq([r.text.startsWith('--- Page 1 ---\n\nQuarterly Report\n\nSales went up in every region this year. The northern\nbranches did best'), r.text.includes('while trans-\nport became'), r.text.includes('audited.\n\n--- Page 2 ---\n\nNotes\n\nPrices')], [true, true, true], 'lines as laid out');
    const pic = await image(60, 85, (g) => { g.fillStyle = '#c8283c'; g.fillRect(0, 0, 60, 85); });
    await fails(run({}, [new File([await P.imagesToPdf([{ bytes: new Uint8Array(await pic.arrayBuffer()), kind: 'png' }], 'a4', 'portrait', 0)], 'scan.pdf')]), /scan/); await fails(run({}, [new File(['hello'], 'a.pdf')]), /not a PDF/);
  },
  'pdf-to-jpg': async ({ run, eq, near, pixels, at, make, fails }) => {
    const f = await make(3);
    let r = await run({}, [f]); let p = await pixels(r.files[0]);
    eq([r.files.length, r.files.map((x) => x.name).join(), r.files[0].blob.type, p.width, p.height], [3, 'sample-1.jpg,sample-2.jpg,sample-3.jpg', 'image/jpeg', 1240, 1754]);
    [56, 122, 153].forEach((c, i) => near(at(p, 625, 1545)[i], c, 4, 'box of page 1')); [255, 255, 255].forEach((c, i) => near(at(p, 1100, 1200)[i], c, 2, 'paper is white'));
    r = await run({ f: 'png', d: 72, p: '2-3' }, [f]); p = await pixels(r.files[0]);
    eq([r.files.map((x) => x.name).join(), r.files[0].blob.type, p.width, p.height, at(p, 500, 600)], ['sample-2.png,sample-3.png', 'image/png', 595, 842, [255, 255, 255, 255]]);
    [82, 122, 153].forEach((c, i) => near(at(p, 300, 742)[i], c, 2, 'box of page 2'));
    let dark = 0; for (let y = 60; y < 95; y++) for (let x = 56; x < 200; x++) if (at(p, x, y)[0] < 80) dark++; eq(dark > 150, true, 'the heading is drawn');
    eq((await pixels((await run({ f: 'png', d: 300, p: '1' }, [f])).files[0])).width, 2480); await fails(run({ p: '9' }, [f]), /./); await fails(run({}, [new File(['hello'], 'a.pdf')]), /not a PDF/);
  },
  'text-to-pdf': async ({ run, read, eq, near, fails }) => {
    let [p] = await read((await run({ t: 'Hello <World> & "you"\n\nCafé € – done' })).files[0]);
    eq(p.text, 'Hello <World> & "you" Café € – done'); near(p.words[0].x, 56.7, 0.5); near(p.words.at(-1).y - p.words[0].y, 2 * 11 * 1.4, 0.5);
    const long = Array.from({ length: 3000 }, (_, i) => 'word' + i).join(' ') + ' ' + 'x'.repeat(400);
    const all = await read((await run({ t: long, s: 'a5', f: 'Courier' })).files[0]);
    eq(all.flatMap((q) => q.words.map((w) => w.t)).join('').replace(/ /g, ''), long.replace(/ /g, ''), 'no word is lost');
    eq(all.every((q) => q.words.every((w) => w.x1 <= q.w - 56.6 + 1 && w.y1 <= q.h - 50 && w.y >= 50)), true, 'all inside the margins');
    eq((await read((await run({ t: 'Привет, 世界' })).files[0])).length, 1, 'other scripts are drawn as a picture'); await fails(run({ s: 'a5', m: 80 }), /no room/);
  },
  'pdf-page-resizer': async ({ run, read, eq, near, same, make, turned }) => {
    const f = await make(2); const src = await read(f); let out = await read((await run({ s: 'letter' }, [f])).files[0]);
    eq(out.length, 2); near(out[0].w, 612, 0.1); near(out[0].h, 792, 0.1); const k = 792 / 841.89; same(src[1], out[1], k, (612 - 595.28 * k) / 2, 0);
    for (const by of [90, 180, 270]) { const t = await turned(f, by); const a = (await read(t))[0]; const b = (await read((await run({ s: 'a5' }, [t])).files[0]))[0]; near(b.w, by === 180 ? 419.53 : 595.28, 0.1); same(a, b, 0.70476, 0, 0, 'turned ' + by); }
  },
  'crop-pdf': async ({ run, read, eq, near, same, make, turned, fails }) => {
    const mm = 72 / 25.4; const o = { t: 10, b: 20, l: 30, r: 5 };
    for (const by of [0, 90, 180, 270]) { const t = await turned(await make(2), by); const src = await read(t); const out = await read((await run({ ...o, p: '1' }, [t])).files[0]); near(out[0].w, src[0].w - 35 * mm, 0.1); near(out[0].h, src[0].h - 30 * mm, 0.1); same(src[0], out[0], 1, -30 * mm, -10 * mm, 'turned ' + by); near(out[1].w, 595.28, 0.1); }
    eq((await run({})).rows[1][1], '180 × 267 mm'); await fails(run({ t: 200, b: 200 }), /Nothing would be left of page 1/); await fails(run({ p: '9' }), /out of range/);
  },
  'pdf-pages-per-sheet': async ({ run, read, eq, same, make, turned }) => {
    const f = await make(5); const src = await read(f); const g = (4 * 72) / 25.4; const k = (595.28 - 3 * g) / 2 / 595.28; const ch = (841.89 - 3 * g) / 2; const top = (r) => g + r * (ch + g) + (ch - 841.89 * k) / 2;
    let r = await run({ k: '2x2', f: '' }, [f]); let out = await read(r.files[0]); eq([out.length, r.rows[0][1]], [2, 2]);
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([c, w], i) => same(src[i], out[0], k, g + c * (595.28 * k + g), top(w), 'page ' + (i + 1))); same(src[4], out[1], k, g, top(0));
    out = await read((await run({ k: '2x2', f: '', d: 'c' }, [f])).files[0]); same(src[1], out[0], k, g, top(1), 'column order');
    out = await read((await run({ k: '2x1', g: 0, f: '' }, [f])).files[0]); eq([out.length, Math.round(out[0].w)], [3, 842]); same(src[1], out[0], 0.70712, 420.94, 0);
    const t = await turned(f, 90); out = await read((await run({ k: '1x2', g: 0, f: '' }, [t])).files[0]); eq(out[0].text.includes('Page 1'), true); same((await read(t))[0], out[0], 0.70707, 0, 0, 'turned');
  },
  'pdf-booklet-maker': async ({ run, read, eq, make }) => {
    const order = async (n, o) => (await read((await run(o ?? {}, [await make(n)])).files[0])).map((p) => p.words.filter((w, i, a) => a[i - 1]?.t === 'Page').sort((a, b) => a.x - b.x).map((w) => (w.x < p.w / 2 ? 'L' : 'R') + w.t).join(' '));
    eq(await order(8), ['L8 R1', 'L2 R7', 'L6 R3', 'L4 R5']); eq(await order(5), ['R1', 'L2', 'R3', 'L4 R5']); eq(await order(4, { d: 'r' }), ['L1 R4', 'L3 R2']); eq((await run({}, [await make(5)])).rows.slice(0, 3).map((r) => r[1]), [2, 8, 3]);
  },
  'add-blank-pages-to-pdf': async ({ run, read, eq, make, fails }) => { const f = await make(3); const look = async (o) => (await read((await run(o, [f])).files[0])).map((p) => p.words[1]?.t ?? '-').join(''); eq(await look({ m: 'odd' }), '123-'); eq(await look({ m: 'each' }), '1-2-3-'); eq(await look({ m: 'at', p: '0, 2' }), '-12-3'); eq(await look({ m: '4' }), '123-'); eq((await run({ m: 'odd' }, [await make(2)])).rows[0][1], 0); await fails(run({ m: 'at', p: '7' }, [f]), /out of range/); },
  'pdf-metadata-editor': async ({ run, read, eq, fails }) => { const f = (await run({ t: 'Zażółć 日本', a: 'Anna', k: 'one, two', l: 'en-GB' })).files[0]; const i = (await read(f)).info; eq([/Title:\s+(.*)/.exec(i)[1], /Author:\s+(.*)/.exec(i)[1], /Keywords:\s+(.*)/.exec(i)[1]], ['Zażółć 日本', 'Anna', 'one two']); let r = await run({}); eq(r.table.rows[0], ['Title', 'Sample', 'Sample']); r = await run({ e: '1' }); eq(r.table.rows[0], ['Title', 'Sample', '–']); await fails(run({ l: 'English!' }), /language/); },
  'pdf-info': async ({ run, eq, make }) => { let r = await run({}, [await make(4)]); const v = Object.fromEntries(r.rows); eq([v.Pages, v['Page size'], v.Title, v['Form fields']], [4, 'A4, 210 × 297 mm', 'Sample', 0]); r = await run({}, [await make(4), await make(3, 'b.pdf', [612, 792])]); eq([r.rows[0][1], r.table.rows[1].slice(0, 3)], [7, ['b.pdf', 3, 'Letter, 215.9 × 279.4 mm']]); },
  'flatten-pdf-form': async ({ run, read, eq, make, fails }) => { const p = await read((await run()).files[0]); eq([/Form:\s+(\w+)/.exec(p.info)[1], /Anna Example/.test(p[0].text), /India/.test(p[0].text)], ['none', true, true]); await fails(run({}, [await make(1)]), /no form fields/); },
  'pdf-form-data-extractor': async ({ run, eq, make, fails }) => { eq(JSON.parse((await run()).text), { name: 'Anna Example', newsletter: 'yes', country: 'India' }); await fails(run({}, [await make(1)]), /no form fields/); },
  'add-image-to-pdf': async ({ run, read, eq, near, make, turned, image, fails }) => {
    const mm = 72 / 25.4; const pic = await image(100, 50, (g) => { g.fillStyle = '#c8283c'; g.fillRect(0, 0, 100, 50); g.fillStyle = '#0000ff'; g.fillRect(0, 0, 50, 25); });
    for (const by of [0, 90, 180, 270]) { const p = (await read((await run({ p: '1', w: 40, x: 60, y: 30 }, [await turned(await make(2), by), pic])).files[0])); const c = (x, y) => p[0].px(x * mm, y * mm); eq([c(65, 33), c(95, 33), c(65, 47), c(95, 47)], [[0, 0, 255], [200, 40, 60], [200, 40, 60], [200, 40, 60]], 'turned ' + by); eq([c(59, 40), c(101, 40), c(80, 51)].map((q) => q[0] === 200 || q[2] === 255 && q[0] === 0), [false, false, false], 'edges ' + by); }
    const r = await run({ p: 'last', w: 40, x: 60, y: 30 }, [await make(3), pic]); const p = await read(r.files[0]); eq(p.map((q) => q.px(95 * mm, 47 * mm)[0] === 200), [false, false, true]);
    await fails(run({}, [await make(1), await make(1)]), /one PDF and one picture/); await fails(run({}, [await make(1), new File(['x'], 'x.png')]), /must be a PNG or JPEG/);
  },
  'split-pdf-pages-in-half': async ({ run, read, eq, near, same, turned }) => { const [f] = await (async () => [await (await import('/src/specs/pdfFiles.ts')).samplePdf(2, 's.pdf', [841.89, 595.28])])(); const src = await read(f); let out = await read((await run({}, [f])).files[0]); eq(out.length, 4); near(out[0].w, 420.95, 0.1); same(src[0], out[0], 1, 0, 0); same(src[0], out[1], 1, -420.95, 0); same(src[1], out[2], 1, 0, 0); out = await read((await run({ d: 'h', p: 30, o: 'r', f: '1' }, [f])).files[0]); eq(out.length, 3); near(out[0].h, 595.28, 0.1); near(out[1].h, 595.28 * 0.7, 0.1); same(src[1], out[1], 1, 0, -595.28 * 0.3); const t = await turned(f, 90); out = await read((await run({}, [t])).files[0]); same((await read(t))[0], out[1], 1, -297.64, 0, 'turned'); },
  'interleave-pdf': async ({ run, read, eq, make }) => { const look = (p) => p.map((q) => (q.w > 500 ? 'a' : 'b') + q.words[1].t).join(' '); eq(look(await read((await run()).files[0])), 'a1 b3 a2 b2 a3 b1'); eq(look(await read((await run({ r: '', k: 2 }, [await make(3), await make(2, 'b.pdf', [400, 600])])).files[0])), 'a1 a2 b1 b2 a3'); },
  'pdf-header-footer': async ({ run, read, eq, near, make, turned }) => { for (const by of [0, 90, 180, 270]) { const p = await read((await run({ hl: 'Left', fr: '{page}/{pages}', fl: '', hc: '{title}', m: 10 }, [await turned(await make(3), by)])).files[0]); const w = (t) => p[0].words.find((x) => x.t === t); near(w('Left').x, 28.35, 0.5, 'turned ' + by); near(w('1/3').x1, p[0].w - 28.35, 0.5); near((w('Sample').x + w('Sample').x1) / 2, p[0].w / 2, 0.5); eq([w('Left').y < 40, w('1/3').y > p[0].h - 45, p[2].text.includes('3/3')], [true, true, true]); } const p = await read((await run({ f: '1' })).files[0]); eq([p[0].text.includes('/ 4'), p[1].text.includes('2 / 4')], [false, true]);
    // A file that Preview saved again still carries its old object stream, which pdf-lib alone unpacks over the live objects (scripts/pdfkit-sample.mjs).
    const saved = new File([Uint8Array.from(atob((await import('/scripts/pdfkit-sample.mjs')).default), (c) => c.charCodeAt(0))], 'preview.pdf'); const q = await read((await run({ hc: '{title}' }, [saved])).files[0]); eq([q.length, q[0].text.includes('Quarterly Report'), q[0].text.includes('Page one alpha'), q[1].text.includes('Page two bravo'), /Title:\s+Quarterly Report/.test(q.info)], [2, true, true, true, true], 'saved by Preview'); },
  'pdf-overlay': async ({ run, read, eq, make, image, P }) => { const pic = await image(60, 85, (g) => { g.fillStyle = '#c8283c'; g.fillRect(0, 0, 60, 85); }); const red = new File([await P.imagesToPdf([{ bytes: new Uint8Array(await pic.arrayBuffer()), kind: 'png' }], 'a4', 'portrait', 0)], 'red.pdf'); const f = await make(2); let p = await read((await run({}, [f, red])).files[0]); eq([p[1].px(300, 550), p[1].px(300, 700)], [[200, 40, 60], [82, 122, 153]].map((c) => c), 'behind'); p = await read((await run({ m: 'f' }, [f, red])).files[0]); eq(p[1].px(300, 700), [200, 40, 60], 'in front'); p = await read((await run({ r: 'n' }, [f, red])).files[0]); eq(p[1].px(300, 550), [255, 255, 255], 'stops'); },
  'pdf-poster-maker': async ({ run, read, eq, same, make }) => { const f = await make(1); const [src] = await read(f); const r = await run({ k: '' }, [f]); const out = await read(r.files[0]); eq([out.length, r.rows[1][1], r.rows[2][1]], [4, '2 across, 2 down', '39 × 55.2 cm']); const mm = 72 / 25.4; const [m, o] = [5 * mm, 10 * mm]; const [w, h] = [595.28 - 2 * m, 841.89 - 2 * m]; const k = (2 * w - o) / 595.28; let color = 0; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([c, q], i) => { color += same(src, out[i], k, m - c * (w - o), m - q * (h - o), 'sheet ' + i, [m, m, 595.28 - m, 841.89 - m]).color[0]; }); eq(color > 1000, true); },
  'extract-images-from-pdf': async ({ run, eq, near, pixels, at, image, P, make, fails }) => { let r = await run(); let p = await pixels(r.files[0]); eq([p.width, p.height, at(p, 5, 0)], [120, 80, [105, 112, 119, 255]]); const jpg = await image(64, 40, (g) => { g.fillStyle = '#c8283c'; g.fillRect(0, 0, 64, 40); }, 'image/jpeg'); const bytes = new Uint8Array(await jpg.arrayBuffer()); r = await run({}, [new File([await P.imagesToPdf([{ bytes, kind: 'jpeg' }], 'a4', 'auto', 0)], 'j.pdf')]); eq([r.files[0].name, r.files[0].blob.size], ['image-1.jpg', bytes.length]); await fails(run({}, [await make(1)]), /no pictures/); await fails(run({ m: 500 }), /very small/); },
  'printable-paper-generator': async ({ run, read, eq }) => { const mm = 72 / 25.4; const ink = (p, x, y) => [-1, 0, 1].some((d) => p.px(x * mm + d, y * mm + d)?.[0] < 250); for (const [k, on, off] of [['grid', [[10, 50.5], [15, 51], [200, 52]], [[12.5, 53.5], [8, 51]]], ['dot', [[10, 16], [15, 21]], [[12.5, 13.5], [10, 13.5]]], ['line', [[50, 10], [50, 15]], [[50, 12.5], [8, 15]]], ['graph', [[10, 50], [20, 50.5]], [[8, 50]]]]) { const [p] = await read((await run({ k, c: '#000000' })).files[0]); on.forEach(([x, y]) => eq(ink(p, x, y), true, `${k} line at ${x}, ${y}`)); off.forEach(([x, y]) => eq(ink(p, x, y), false, `${k} blank at ${x}, ${y}`)); } for (const k of ['iso', 'hex', 'music', 'cornell']) for (const l of ['', '1']) { const [p] = await read((await run({ k, l, c: '#000000' })).files[0]); let n = 0; let out = 0; for (let y = 1; y < p.h - 2; y++) for (let x = 1; x < p.w - 2; x++) if (p.px(x, y)[0] < 200) { n++; if (x < 27 || y < 27 || x > p.w - 27 || y > p.h - 27) out++; } eq([n > 2000, out], [true, 0], k + ' stays inside the margins'); } eq((await read((await run({ n: 3 })).files[0])).length, 3); },
  'invoice-generator': async ({ run, read, eq, fails }) => { let r = await run(); let p = await read(r.files[0]); eq([p[0].text.includes('GBP 1,591.20'), p[0].text.includes('265.20'), p[0].text.includes('29 January 2025')], [true, true, true]); eq(p[0].words.filter((w) => w.x < 55 || w.x1 > p[0].w - 55), []); r = await run({ items: 'A; 3; 0.335\nB; 1; 10', tax: 7.5, disc: 10 }); eq(r.rows.map((x) => x[1].copy ?? x[1]).slice(0, 4), ['10.65', '11.01', '-1.10', '0.74'], 'sums'); p = await read((await run({ items: Array.from({ length: 80 }, (_, i) => `Item number ${i} with a rather long description that needs two lines; 1; 1000`).join('\n') })).files[0]); eq([p.length > 1, p.at(-1).text.includes('96,000.00'), p.every((q) => q.words.every((w) => w.y1 < q.h - 40))], [true, true, true]); await fails(run({ items: 'Logo; 1' }), /Item 1 must be/); await fails(run({ cur: 'pounds' }), /three letters/); },
  'address-label-maker': async ({ run, read, eq, near, fails }) => { const mm = 72 / 25.4; let p = await read((await run()).files[0]); const f = (t) => p[0].words.find((w) => w.t === t); near(f('Anna').x, 11.2 * mm, 0.5); near(f('Sample').x, 77.2 * mm, 0.5); eq(f('Anna').y > 15.1 * mm && f('Bristol').y1 < 53.2 * mm, true); p = await read((await run({ s: 21 })).files[0]); eq([p.length, p[0].words[0].t, p[1].words[0].t], [2, 'Anna', 'Sample']); near(f('Anna').x, (7.2 + 132 + 4) * mm, 0.5); p = await read((await run({ t: 'x'.repeat(200), c: 22 })).files[0]); eq([p.length, p[0].words[0].x1 < 70.7 * mm], [2, true]); await fails(run({ k: 'a4,2,4,99.1,67.7,4.65,13.1,2.5,0', s: 9 }), /only 8 labels/); },

  /* ---- Files ---- */
  'zip-file-creator': async ({ run, eq, open, specs }) => { const f = [new File(['aaaa'.repeat(500)], 'a.txt'), new File(['b'], 'a.txt'), new File(['é'], '日本.txt')]; const r = await run({ d: '../in\\side', n: 'my:zip.zip' }, f); eq(r.files[0].name, 'my-zip.zip'); eq(r.files[0].blob.size < 700, true); const out = await specs['zip-extractor'].run({ files: [new File([r.files[0].blob], 'x.zip')], s: { f: '' }, n: {}, b: {} }); eq(out.table.rows.map((x) => x[0]), ['in/side/a.txt', 'in/side/a-2.txt', 'in/side/日本.txt']); eq(await out.files[2].blob.text(), 'é'); },
  'zip-extractor': async ({ run, eq, fails, text }) => { const r = await run(); eq([r.files.map((f) => f.name), await text(r.files[0])], [['notes_hello.txt', 'table.csv'], 'Hello from a ZIP file.\n']); eq((await run({ f: 'CSV' })).files.length, 1); await fails(run({ f: 'nope' }), /No file name contains/); await fails(run({}, [new File(['abc'], 'a.zip')]), /not a ZIP/); await fails(run({}, [new File([Uint8Array.from([80, 75, 3, 4, 0, 0, 0, 0, 0, 0])], 'a.zip')]), /damaged/); },
  'gz-file-opener': async ({ run, eq, fails, text, raw }) => { const r = await run(); eq(r.files[0].name, 'log.txt.gz'); const s = await new Response(r.files[0].blob.stream().pipeThrough(new DecompressionStream('gzip'))).text(); eq(s, 'The same line again and again.\n'.repeat(200)); const gz = await new Response(new Blob(['hello']).stream().pipeThrough(new CompressionStream('gzip'))).blob(); const b = await run({}, [new File([gz], 'x.json.gz')]); eq([b.files[0].name, await text(b.files[0])], ['x.json', 'hello']); await fails(run({ m: 'd' }, [new File(['abc'], 'a')]), /not a gzip/); const cut = (await raw(gz)).slice(0, 12); await fails(run({}, [new File([cut], 'a.gz')]), /damaged/); },
  'tar-extractor': async ({ run, eq, fails, text }) => { const r = await run(); eq([r.files.map((f) => f.name), await text(r.files[1])], [['docs_readme.txt', 'data.csv'], 'a,b\n1,2\n']); await fails(run({}, [new File(['x'.repeat(2000)], 'a.tar')]), /not a TAR/); await fails(run({}, [new File([], 'a.tar')]), /empty/); },
  'tar-creator': async ({ run, eq, specs, text }) => { const name = 'ein-sehr-langer-name-'.repeat(8) + 'ü.txt'; for (const z of ['1', '']) { const r = await run({ z }, [new File(['one'], 'a.txt'), new File(['two'], name)]); const o = await specs['tar-extractor'].run({ files: [new File([r.files[0].blob], 'x')], s: { f: '' }, n: {}, b: {} }); eq([o.table.rows.map((x) => x[0]), await text(o.files[1])], [['a.txt', name], 'two']); } },
  'file-splitter': async ({ run, eq, fails, text }) => { const f = new File(['0123456789'], 'x.bin'); const r = await run({ n: 3 }, [f]); eq([r.files.map((x) => x.name), await Promise.all(r.files.map(text))], [['x.bin.001', 'x.bin.002', 'x.bin.003'], ['0123', '4567', '89']]); eq(r.rows[2][1], '84d89877f0d4041efb6bf91a16f0248f2fd573e6af05c19f96bedb9f882f7882'); await fails(run({ m: 's', s: 10 }, [f]), /smaller than one part/); },
  'file-joiner': async ({ run, eq, text, fails }) => { const p = ['x.txt.010', 'x.txt.002', 'x.txt.001'].map((n, i) => new File([String(3 - i)], n)); let r = await run({}, p); eq([r.files[0].name, await text(r.files[0]), r.note], ['x.txt', '123', 'Part 3 seems to be missing.']); r = await run({ o: '' }, p); eq(await text(r.files[0]), '321'); r = await run({ h: 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3' }, p); eq(r.tone, 'success'); r = await run({ h: 'b'.repeat(64) }, p); eq(r.tone, 'error'); await fails(run({ h: 'xyz' }, p), /64 characters/); },
  'file-type-identifier': async ({ run, eq, specs }) => { const b = (...x) => Uint8Array.from(x); const zip = (await specs['zip-file-creator'].run({ files: [new File(['x'], 'document.xml')], s: { n: 'a', l: '6', d: 'word' }, n: {}, b: {} })).files[0].blob; const r = await run({}, [new File([b(137, 80, 78, 71, 13, 10, 26, 10)], 'a.png'), new File([b(0xff, 0xd8, 0xff, 0xe0)], 'b.png'), new File(['%PDF-1.7'], 'c'), new File([zip], 'd.docx'), new File(['{"a":1}'], 'e.json'), new File(['hello'], 'f.md'), new File([], 'g.txt'), new File(['<svg xmlns=""></svg>'], 'h.svg'), new File(['1\r\n00:00:01,000 --> 00:00:02,000\r\nHi'], 'i.srt'), new File([b(77, 90, 144, 0)], 'j.pdf'), new File([b(1, 2, 0, 9)], 'k.dat')]); eq(r.table.rows.map((x) => [x[1], x[3]].join(' ')).slice(0, 9), ['PNG image Yes', 'JPEG image No', 'PDF document No', 'Word document Yes', 'JSON data Yes', 'Plain text (UTF-8) Yes', 'Empty file Yes', 'SVG image Yes', 'SubRip subtitles Yes']); eq([r.table.rows[9][3], r.table.rows[10][1]], ['No', 'Unknown binary data']); },
  'text-encoding-converter': async ({ run, eq, raw }) => { let r = await run(); eq([r.text, r.table.rows[0][1]], ['Café €5\n', 'WINDOWS-1252']); r = await run({ f: 'shift_jis', t: 'b' }, [new File([Uint8Array.from([0x93, 0xfa, 0x96, 0x7b])], 'j.txt')]); eq([...(await raw(r.files[0].blob))], [0xef, 0xbb, 0xbf, 0xe6, 0x97, 0xa5, 0xe6, 0x9c, 0xac]); r = await run({ t: 'w' }, [new File(['aé'], 'x')]); eq([...(await raw(r.files[0].blob))], [255, 254, 97, 0, 233, 0]); r = await run({}, [new File([Uint8Array.from([255, 254, 97, 0])], 'x')]); eq([r.text, r.table.rows[0][1]], ['a', 'UTF-16LE with BOM']); },
  'line-ending-converter': async ({ run, eq, text, raw, fails }) => { const f = [new File(['a \r\nb\rc\n\n\n'], 'x')]; let r = await run({}, f); eq([await text(r.files[0]), r.table.rows[0].slice(1)], ['a \nb\nc\n\n\n', [1, 3, 1]]); r = await run({ t: '\\r\\n', s: '1', e: '1' }, f); eq(await text(r.files[0]), 'a\r\nb\r\nc\r\n'); r = await run({}, [new File([Uint8Array.from([0xef, 0xbb, 0xbf, 0xe9, 13, 10])], 'x')]); eq([...(await raw(r.files[0].blob))], [0xe9, 10]); await fails(run({}, [new File([Uint8Array.from([255, 254, 97, 0])], 'x')]), /Convert it to UTF-8/); },
  'subtitle-converter': async ({ run, eq, fails }) => { let r = await run(); eq(r.text, 'WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nHello and welcome.\n\n00:00:04.000 --> 00:00:07.250\n<i>This is a sample</i>\nwith two lines.\n'); const v = new File(['WEBVTT\n\nNOTE x\n\ncue\n01:02.5 --> 01:03.000 align:start\nHi\n'], 'a.vtt'); r = await run({}, [v]); eq([r.text, r.file], ['1\n00:01:02,500 --> 00:01:03,000\nHi\n', 'a.srt']); eq((await run({ t: 'txt' })).text, 'Hello and welcome.\nThis is a sample with two lines.\n'); await fails(run({}, [new File(['hello'], 'a.srt')]), /No subtitles/); },
  'subtitle-time-shifter': async ({ run, eq }) => { let r = await run(); eq(r.text.includes('00:00:02,500 --> 00:00:05,000'), true); r = await run({ d: -4 }); eq([r.rows[0][1], r.text.startsWith('1\n00:00:00,000 --> 00:00:03,250')], [1, true]); r = await run({ d: 0, r: '25/24' }); eq(r.text.includes('00:00:03,840 --> 00:00:06,960'), true, 'speed'); r = await run({ d: 1, f: 2 }); eq([r.text.includes('00:00:01,000 -->'), r.text.includes('00:00:05,000 -->')], [true, true]); },
  'file-to-base64': async ({ run, eq }) => { eq((await run()).text, 'SGVsbG8='); eq((await run({ f: 'url' })).text, 'data:text/plain;base64,SGVsbG8='); const m = (await run({ f: 'mime' }, [new File(['x'.repeat(100)], 'x')])).text.split('\r\n'); eq(m.map((l) => l.length), [76, 60]); },
  'base64-to-file': async ({ run, eq, text, fails }) => { let r = await run(); eq([r.files[0].name, r.rows[0][1]], ['file.pdf', 'PDF document']); r = await run({ t: 'data:text/plain;charset=utf-8;base64,SGVs\n bG8', n: 'a/b.txt' }); eq([r.files[0].name, await text(r.files[0])], ['a-b.txt', 'Hello']); await fails(run({ t: 'a*b' }), /not valid/); await fails(run({ t: 'abcde' }), /not valid/); },
  'bulk-file-renamer': async ({ run, eq, fails, specs }) => { const names = async (o) => (await run(o)).table.rows.map((r) => r[1]); eq(await names({ p: 'paris-{n:2}', c: 'l' }), ['paris-01.jpg', 'paris-02.jpg', 'paris-03.txt']); eq(await names({ f: 'IMG_(\\d+)', r: '$1-img', x: '1' }), ['0012-img.JPG', '0013-img.JPG', 'notes (copy).TXT']); eq(await names({ f: '(copy)', r: '$&' }), ['IMG_0012.JPG', 'IMG_0013.JPG', 'notes $&.TXT']); eq(await names({ c: 's' }), ['img-0012.jpg', 'img-0013.jpg', 'notes-copy.txt']); eq(await names({ p: 'same' }), ['same.JPG', 'same-2.JPG', 'same.TXT']); await fails(run({ f: '(', x: '1' }), /not valid/); const z = await specs['zip-extractor'].run({ files: [new File([(await run({ p: '{n}' })).files[0].blob], 'x')], s: { f: '' }, n: {}, b: {} }); eq(z.table.rows.map((r) => r[0]), ['1.JPG', '2.JPG', '3.TXT']); },
  'duplicate-file-finder': async ({ run, eq }) => { const r = await run(); eq([r.rows[1][1], r.rows[2][1].copy, r.table.rows.map((x) => x[1])], [1, '4', ['a.txt', 'copy of a.txt']]); eq((await run({}, [new File(['a'], 'a'), new File(['b'], 'b')])).tone, 'success'); },
  'file-comparer': async ({ run, eq }) => { let r = await run(); eq([r.rows[0][1], r.rows[4][1], r.table.rows[0]], ['No', 10, [10, '0xa', '62  b', '67  g']]); const f = (s) => new File([s], 'x'); r = await run({}, [f('abc'), f('abc')]); eq([r.rows[0][1], r.tone], ['Yes', 'success']); r = await run({}, [f('abc'), f('ab')]); eq([r.rows[4][1], r.note], [2, 'The first file is 1 bytes longer.']); },
  'text-file-merger': async ({ run, eq }) => { eq((await run()).text, 'It was a dark night.\nThen came the morning.\n'); eq((await run({ s: 'h' })).text, '=== chapter1.txt ===\nIt was a dark night.\n\n=== chapter2.txt ===\nThen came the morning.\n'); eq((await run({ u: '1' }, [new File(['a\nb\n'], 'x'), new File(['b\nc\n'], 'y')])).text, 'a\nb\nc\n'); },
  'csv-splitter': async ({ run, eq, text, fails }) => { let r = await run(); eq(r.table.rows.map((x) => x[1]), [10, 10, 5]); eq((await text(r.files[2])).split('\n').slice(0, 2), ['id,name,city', '21,"Person, 21",Lima']); r = await run({ m: 'c' }); eq(r.table.rows, [['people-Oslo.csv', 9], ['people-Rome.csv', 8], ['people-Lima.csv', 8]]); await fails(run({ m: 'c', c: 'age' }), /no column “age”/); },
  'csv-merger': async ({ run, eq, text }) => { let r = await run(); eq(await text(r.files[0]), 'name,amount,note\nAnna,10,\nBen,20,\nCleo,30,new\n'); r = await run({ s: '1' }); eq((await text(r.files[0])).split('\n')[3], 'feb.csv,Cleo,30,new'); const f = (s) => new File([s], 'x.csv'); r = await run({ d: '1' }, [f('a;a\n1;2\n'), f('a;a\n1;2\n3;4\n')]); eq(await text(r.files[0]), 'a;a\n1;2\n3;4\n'); r = await run({ h: '' }, [f('1,2\n'), f('3\n')]); eq(await text(r.files[0]), '1,2\n3,\n'); },
  'file-checksum-verifier': async ({ run, eq, fails }) => { let r = await run({ h: 'SHA256 (abc.txt) = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }); eq([r.tone, r.rows[2][1], r.rows[5][1]], ['success', 'a9993e364706816aba3e25717850c26c9cd0d89d', '352441c2']); r = await run({ h: 'A9993E364706816ABA3E25717850C26C9CD0D89E' }); eq(r.tone, 'error'); await fails(run({ h: '900150983cd24fb0d6963f7d28e17f72' }), /MD5/); await fails(run({ h: 'hello' }), /not a checksum/); },
  'file-encryption': async ({ run, eq, fails, text, raw }) => { const f = new File(['Grüße'], 'ä b.txt'); const r = await run({ p: 'pass' }, [f]); const locked = new File([r.files[0].blob], r.files[0].name); const b = await raw(locked); eq([b.length, new TextDecoder().decode(b).includes('txt')], [32 + 2 + 8 + 7 + 16, false]); const d = await run({ p: 'pass' }, [locked]); eq([d.files[0].name, await text(d.files[0])], ['ä b.txt', 'Grüße']); await fails(run({ p: 'Pass' }, [locked]), /password is wrong/); b[40] ^= 1; await fails(run({ p: 'pass' }, [new File([b], 'x')]), /password is wrong/); await fails(run({ p: 'x', m: 'd' }, [f]), /not encrypted with this tool/); const again = await raw((await run({ p: 'pass' }, [f])).files[0].blob); eq(again.slice(4, 32).every((x, i) => x === b[4 + i]), false, 'new salt each time'); },
  'garbled-text-fixer': async ({ run, eq }) => { eq((await run()).text, 'Café München – “Hello” €5'); const spoil = (s, e) => new TextDecoder(e).decode(new TextEncoder().encode(s)); eq((await run({ t: spoil(spoil('naïve “Übung” 😀 日本', 'windows-1252'), 'windows-1252') })).text, 'naïve “Übung” 😀 日本', 'twice'); eq((await run({ t: spoil('Привет, мир', 'windows-1251'), c: 'windows-1251' })).text, 'Привет, мир'); const r = await run({ t: 'Déjà vu, ÀÉ and “fine”' }); eq([r.text, r.rows[0][1]], ['Déjà vu, ÀÉ and “fine”', 0]); },
  'dummy-file-generator': async ({ run, eq, raw, fails }) => { eq((await run({ n: 3, u: 1048576 })).files[0].blob.size, 3145728); const b = await raw((await run({ n: 200, u: 1000, k: 't' })).files[0].blob); eq(new TextDecoder().decode(b).split('\n').slice(0, -1).every((l) => l === 'The quick brown fox jumps over the lazy dog. 0123456789'), true); eq((await raw((await run({ n: 100, u: 1, k: 'z' })).files[0].blob)).every((x) => x === 0), true); await fails(run({ n: 501 }), /At most 500 MB/); },

  /* ---- Documents ---- */
  'xlsx-to-csv': async ({ run, eq, text, pack, fails }) => {
    let r = await run(); eq([r.files.map((f) => f.name), await text(r.files[0])], [['sample-People.csv', 'sample-Cities.csv'], 'name,age,code\n"Anna, B.",31,007\nBen,28,042\n']);
    eq(JSON.parse(await text((await run({ d: 'json' })).files[0]))[0], { name: 'Anna, B.', age: '31', code: '007' });
    const book = (extra, sheet) => pack({ 'xl/workbook.xml': `<workbook xmlns:r="r">${extra}<sheets><sheet name="A" r:id="x"/></sheets></workbook>`, 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="x" Target="/xl/s.xml"/></Relationships>', 'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/><numFmt numFmtId="165" formatCode="#,##0.00\\ &quot;days&quot;"/><numFmt numFmtId="166" formatCode="[h]:mm:ss"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="166"/></cellXfs></styleSheet>', 'xl/sharedStrings.xml': '<sst><si><r><t>ri</t></r><r><t>ch</t></r><rPh><t>x</t></rPh></si></sst>', 'xl/s.xml': `<worksheet><sheetData>${sheet}</sheetData></worksheet>` }, 'a.xlsx');
    r = await run({}, [await book('', '<row r="2"><c r="B2" s="1"><v>45688</v></c><c r="C2" s="2"><v>45688.75</v></c><c r="D2" s="3"><v>1234.5</v></c><c r="E2" s="4"><v>1.5</v></c><c r="AA2" t="s"><v>0</v></c></row><row><c t="b"><v>1</v></c><c><v>1E-7</v></c><c s="1"><v>1</v></c><c t="str"><f>x</f><v>ok</v></c><c s="1"><v>61</v></c></row>')]);
    eq((await text(r.files[0])).split('\n').map((l) => l.replace(/,+$/, '')), ['', ',2025-01-31,2025-01-31 18:00:00,1234.5,36:00:00,,,,,,,,,,,,,,,,,,,,,,rich', 'TRUE,1e-7,1900-01-01,ok,1900-03-01', '']);
    r = await run({}, [await book('<workbookPr date1904="1"/>', '<row><c s="1"><v>44226</v></c></row>')]); eq(await text(r.files[0]), '2025-01-31\n');
    await fails(run({}, [new File(['abc'], 'x.xlsx')]), /not a Excel|not an? Excel/); await fails(run({}, [await pack({ a: 'b' }, 'x.xlsx')]), /not an Excel/); await fails(run({}, [new File([Uint8Array.from([0xd0, 0xcf])], 'x.xls')]), /old or password/);
  },
  'csv-to-xlsx': async ({ run, eq, specs, text }) => { const r = await run({}, [new File(['name,n\n"Müller, <A>",0044\nB,28.5\n,12345678901234567\n'], 'x.csv'), new File(['a;b\n1;-2\n'], 'x.csv')]); const back = await specs['xlsx-to-csv'].run({ files: [new File([r.files[0].blob], 'w.xlsx')], s: { d: ',' }, n: {}, b: {} }); eq([back.files.map((f) => f.name), await text(back.files[0]), await text(back.files[1])], [['w-x.csv', 'w-x-2.csv'], 'name,n\n"Müller, <A>",0044\nB,28.5\n,12345678901234567\n', 'a,b\n1,-2\n']); },
  'docx-to-text': async ({ run, eq, pack, fails }) => { eq((await run()).text, 'Report\nSales went up this year.\nYear\tSum\n2024\t120\n'); eq((await run({ f: 'md' })).text, '# Report\n\nSales went **up** this year.\n\n| Year | Sum |\n| --- | --- |\n| 2024 | 120 |\n'); const w = await pack({ 'word/document.xml': '<w:document xmlns:w="w"><w:body><w:p><w:r><w:t>a</w:t><w:tab/><w:t>b</w:t></w:r><w:del><w:r><w:delText>gone</w:delText></w:r></w:del><w:ins><w:r><w:t>new</w:t></w:r></w:ins><w:hyperlink><w:r><w:t> link</w:t></w:r></w:hyperlink></w:p><w:p><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>item</w:t></w:r></w:p></w:body></w:document>' }, 'a.docx'); eq((await run({}, [w])).text, 'a\tbnew link\n  - item\n'); await fails(run({}, [await pack({ a: 'b' }, 'a.docx')]), /not a Word/); },
  'epub-to-text': async ({ run, eq, fails, pack }) => { const r = await run(); eq([r.text, r.rows.slice(0, 5).map((x) => x[1])], ['One\n\nIt was a dark night.\n\n\nTwo\n\nThen came\nthe morning.\n', ['Two Chapters', 'A. Writer', 'en', 11, 2]]); await fails(run({}, [await pack({ a: 'b' }, 'a.epub')]), /not an EPUB/); },
  'eml-viewer': async ({ run, eq, text, fails }) => { let r = await run(); const v = Object.fromEntries(r.rows); eq([v.Subject, v.From, r.text, r.files[0].name, await text(r.files[0])], ['Café on Friday?', 'Anna Müller <anna@example.com>', 'Shall we meet at the café at ten or later?', 'list.csv', 'a,b\n1,2\n']); r = await run({}, [new File(['From: a@b.c\nSubject: =?iso-8859-1?Q?=E9t=E9?=\n =?iso-8859-1?Q?_2025?=\nContent-Type: multipart/alternative; boundary=x\n\nignored\n--x\nContent-Type: text/html; charset=windows-1252\nContent-Transfer-Encoding: quoted-printable\n\n<p>Hi <b>you</b></p><script>x()</script><p>=80 5</p>\n--x--\n'], 'a.eml')]); eq([r.rows[0][1], r.text], ['été 2025', 'Hi you\n\n€ 5']); await fails(run({}, [new File(['hello'], 'a.eml')]), /not an email/); },
  'vcf-to-csv': async ({ run, eq, text, fails }) => { let r = await run(); eq((await text(r.files[0])).split('\n').slice(1, 3), ['Anna Example,Anna,Example,+44 7700 900123,,anna@example.com,Sample Ltd,Designer,"12 High Street, Bristol, BS1 1AA, UK",1990-05-17,,', 'Ben Sample,,,,+44 7700 900456,,,,,,,']); r = await run({}, [new File(['BEGIN:VCARD\nVERSION:2.1\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:M=C3=BC=\nller;J=C3=B6rg\nTEL;CELL:1\nTEL;CELL:2\nitem1.EMAIL;INTERNET:a@b.c\nNOTE:one\\, two\\nthree\nBDAY:19900517\nPHOTO;BASE64:AAAA\n BBBB\nEND:VCARD\n'], 'a.vcf')]); eq(r.table.rows[0], ['Jörg Müller', 'Jörg', 'Müller', '1; 2', '', 'a@b.c', '', '', '', '1990-05-17', '', 'one, two\nthree']); await fails(run({}, [new File(['x'], 'a')]), /No contacts/); },
  'csv-to-vcf': async ({ run, eq, text, specs, fails }) => { const r = await run(); const t = await text(r.files[0]); eq(t.includes('N:Müller;Anna;;;\r\nFN:Anna Müller\r\nORG:Sample\\, Ltd\r\nTEL;TYPE=CELL:+44 7700 900123'), true); const b = await specs['vcf-to-csv'].run({ files: [new File([t], 'a')], s: { f: 's' }, n: {}, b: {} }); eq(b.table.rows.map((x) => [x[0], x[3], x[6], x[8]]), [['Anna Müller', '+44 7700 900123', 'Sample, Ltd', 'Bristol'], ['Ben', '07700 900456', '', '']]); const long = await text((await run({}, [new File(['Name,Note\nA,' + 'ü'.repeat(200) + '\n'], 'x')])).files[0]); eq(long.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75), true, 'lines are folded'); await fails(run({}, [new File(['x,y\n1,2\n'], 'x')]), /No column with a name/); },
  'ics-to-csv': async ({ run, eq, fails }) => { let r = await run(); eq(r.table.rows, [['Team meeting', '2025-03-10', '09:00', '2025-03-10', '10:30', 'UTC', 'Room 2, first floor', '', ''], ['Trip', '2025-04-01', '', '2025-04-02', '', '', '', '', '']]); r = await run({}, [new File(['BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;TZID=Europe/Berlin:20251231T233000\nDURATION:PT1H30M\nSUMMARY:Lon\n g\nBEGIN:VALARM\nSUMMARY:Alarm\nEND:VALARM\nRRULE:FREQ=YEARLY\nEND:VEVENT\nEND:VCALENDAR'], 'a')]); eq(r.table.rows, [['Long', '2025-12-31', '23:30', '2026-01-01', '01:00', 'EUROPE/BERLIN', '', '', 'FREQ=YEARLY']]); await fails(run({}, [new File(['x'], 'a')]), /No events/); },
  'jupyter-notebook-converter': async ({ run, eq, fails }) => { eq((await run()).text, '# Analysis\nFirst steps.\n\n```python\nx = 2\nprint(x ** 10)\n```\n\n```\n1024\n```\n'); eq((await run({ f: 'py' })).text, '# # Analysis\n# First steps.\n\nx = 2\nprint(x ** 10)\n'); await fails(run({}, [new File(['{}'], 'a')]), /not a Jupyter/); await fails(run({}, [new File(['x'], 'a')]), /not valid JSON/); },
  'whatsapp-chat-analyzer': async ({ run, eq, fails }) => { let r = await run(); eq(r.table.rows.map((x) => [x[0], x[1], x[3], x[4]]), [['Anna', 3, 2.3, 0], ['Ben', 2, 2, 1]]); let v = Object.fromEntries(r.rows); eq([v.Messages, v.From, v.To, v['Busiest day'], v['Top emoji']], [5, '2025-01-12', '2025-01-13', '2025-01-12 (3)', '😂 2  🌞 1']); r = await run({}, [new File(['[1/13/25, 9:05:01\u202fPM] ~ Zoë: Hi there\r\n[1/13/25, 12:05:01\u202fAM] Al: ok: fine\r\n\u200e[1/14/25, 9:06:00 AM] Al: \u200eimage omitted\r\n'], 'c.txt')]); v = Object.fromEntries(r.rows); eq([v.From, v.To, r.table.rows.map((x) => [x[0], x[1], x[4]]), /<text x="[\d.]+" y="176"[^>]*>21/.test(r.svg)], ['2025-01-13', '2025-01-14', [['Al', 2, 1], ['Zoë', 1, 0]], true]); await fails(run({}, [new File(['x'], 'a')]), /No messages/); },
  'kindle-highlights-converter': async ({ run, eq, fails }) => { eq((await run()).text, '## Walden (Henry David Thoreau)\n\n> Simplify, simplify. (page 12)\n\n**Note:** Think about this (page 12)\n'); const c = (t) => `Book\r\n- Your Highlight on Location 1-2 | Added on x\r\n\r\n${t}\r\n==========\r\n`; const f = [new File([c('one two') + c('one two three') + c('one two three')], 'c')]; const r = await run({ f: 'txt' }, f); eq([r.text, r.rows[2][1]], ['Book\n\none two three\n', 2]); eq((await run({ f: 'csv', d: '' }, f)).text.split('\n').length, 5); await fails(run({ b: 'zzz' }), /No book/); await fails(run({}, [new File(['x'], 'a')]), /No highlights/); },
  'har-file-analyzer': async ({ run, eq, fails }) => { const r = await run(); const v = Object.fromEntries(r.rows); eq([v.Requests, v.Transferred.copy, v.Failed, v.Hosts, v['Time from first to last'].copy, r.table.rows[0][0]], [4, '507420', 1, 2, '0.7', 'https://cdn.example.net/photo.jpg']); await fails(run({}, [new File(['{}'], 'a')]), /not a HAR/); },
  'gpx-analyzer': async ({ run, eq, near, fails }) => { const pt = (lat, lon, ele, t) => `<trkpt lat="${lat}" lon="${lon}"><ele>${ele}</ele>${t === undefined ? '' : `<time>${new Date(1.7e12 + t * 1000).toISOString()}</time>`}</trkpt>`; const f = (x) => [new File([`<gpx><trk><trkseg>${x}</trkseg></trk></gpx>`], 'a.gpx')]; let r = await run({}, f(pt(0, 0, 100, 0) + pt(0, 0.1, 150, 3600) + pt(0, 0.1, 151, 7200) + pt(0, 0.2, 120, 10800))); let v = Object.fromEntries(r.rows); near(Number(v.Distance.copy), 22.24, 0.01); eq([v.Climb.copy, v.Descent.copy, v['Total time'], v['Time moving']], ['50', '30', '3:00:00', '2:00:00']); near(Number(v['Average speed moving'].copy), 11.1, 0.05); eq(v.Pace, '5:24 per km'); r = await run({ u: 'm' }, f(pt(0, 0, 1) + pt(1, 0, 1))); near(Number(r.rows[0][1].copy), 69.09, 0.01); eq(/no times/.test(r.note), true); await fails(run({}, [new File(['<a/>'], 'a')]), /No track/); await fails(run({}, [new File(['x<'], 'a')]), /not a GPX/); },
  'pptx-to-text': async ({ run, eq, pack, fails }) => {
    let r = await run();
    eq(r.text, 'Slide 1: Quarterly review\nSales rose by 12%\n  Europe led the way\nNotes:\nThank the team first.\n\nSlide 2: Next steps\nOpen two shops\n'); eq(r.rows.map((x) => x[1]), [2, 19, 1]);
    eq((await run({ f: 'md' })).text, '## Slide 1: Quarterly review\n\n- Sales rose by 12%\n  - Europe led the way\n\n> **Notes**\n> Thank the team first.\n\n## Slide 2: Next steps\n\n- Open two shops\n');
    eq((await run({ n: '' })).text, 'Slide 1: Quarterly review\nSales rose by 12%\n  Europe led the way\n\nSlide 2: Next steps\nOpen two shops\n');
    const A = 'xmlns:a="a" xmlns:p="p" xmlns:r="r"'; const sld = (x) => `<p:sld ${A}><p:cSld><p:spTree>${x}</p:spTree></p:cSld></p:sld>`; const title = (t) => `<p:sp><p:nvSpPr><p:nvPr><p:ph type="ctrTitle"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:txBody></p:sp>`;
    // The second file is the first slide of the show.
    r = await run({}, [await pack({ 'ppt/presentation.xml': `<p:presentation ${A}><p:sldIdLst><p:sldId id="256" r:id="rId7"/><p:sldId id="257" r:id="rId3"/></p:sldIdLst></p:presentation>`, 'ppt/_rels/presentation.xml.rels': '<Relationships><Relationship Id="rId3" Target="slides/slide1.xml"/><Relationship Id="rId7" Target="/ppt/slides/slide2.xml"/></Relationships>', 'ppt/slides/slide1.xml': sld('<p:sp><p:txBody><a:p><a:r><a:t>Box </a:t></a:r><a:r><a:t>text</a:t></a:r><a:br/><a:r><a:t>line two</a:t></a:r></a:p></p:txBody></p:sp><p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr><a:tc><a:txBody><a:p><a:r><a:t>Year</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>Sum</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>'), 'ppt/slides/slide2.xml': sld(title('Second file, shown first')) }, 'a.pptx')]);
    eq(r.text, 'Slide 1: Second file, shown first\n\nSlide 2\nBox text\nline two\nYear\tSum\n');
    eq((await run({}, [await pack({ 'ppt/slides/slide10.xml': sld(title('Ten')), 'ppt/slides/slide2.xml': sld(title('Two')) }, 'a.pptx')])).text, 'Slide 1: Two\n\nSlide 2: Ten\n', 'by number without a list');
    await fails(run({}, [await pack({ a: 'b' }, 'a.pptx')]), /not a PowerPoint/);
  },
  'json-to-xlsx': async ({ run, eq, specs, text, fails }) => {
    const back = (r) => specs['xlsx-to-csv'].run({ files: [new File([r.files[0].blob], 'w.xlsx')], s: { d: ',' }, n: {}, b: {} });
    let r = await run(); let o = await back(r);
    eq(await text(o.files[0]), 'name,age,member,joined,phone,tags\nAnna Müller,31,TRUE,2024-03-01,0044123,"[""a"",""b""]"\nBen,28.5,FALSE,2023-11-15,,[]\n');
    const z = (await (await import('/src/utils/zip.ts')).loadZip()).unzipSync(new Uint8Array(await r.files[0].blob.arrayBuffer())); const sheet = new TextDecoder().decode(z['xl/worksheets/sheet1.xml']);
    eq(['<c r="B2"><v>31</v></c>', '<c r="C2" t="b"><v>1</v></c>', '<c r="C3" t="b"><v>0</v></c>', '<c r="E2" t="inlineStr"><is><t xml:space="preserve">0044123</t></is></c>', '<c r="D2" t="inlineStr"><is><t xml:space="preserve">2024-03-01</t></is></c>'].map((x) => sheet.includes(x)), [true, true, true, true, true], 'cell types');
    r = await run({}, [new File([JSON.stringify({ A: [[1, 'x'], [-2.5, '7']], B: [true, 'z', { k: 1 }] })], 'a.json')]); o = await back(r);
    eq([o.files.map((f) => f.name), await text(o.files[0]), await text(o.files[1])], [['w-A.csv', 'w-B.csv'], '1,x\n-2.5,7\n', 'value\nTRUE\nz\n"{""k"":1}"\n']);
    o = await back(await run({}, [new File(['[{"a":1},{"b":"x","a":null}]'], 'a.json')])); eq(await text(o.files[0]), 'a,b\n1,\n,x\n', 'keys from every object');
    await fails(run({}, [new File(['{'], 'a.json')]), /not valid JSON/); await fails(run({}, [new File(['[]'], 'a.json')]), /no rows/);
  },
  'bookmarks-file-converter': async ({ run, eq, text, fails }) => {
    let r = await run();
    eq(await text(r.files[0]), 'Title,Address,Folder,Date added\nExample,https://example.com/,Bookmarks bar,2023-11-14T22:13:20Z\nNews & views,https://example.org/news,Bookmarks bar / Reading,2023-11-15T22:13:20Z\nExample again,https://example.com/,,2023-11-16T22:13:20Z\n'); eq(r.rows.map((x) => x[1]), [3, 2, 1]);
    eq(await text((await run({ f: 'md' })).files[0]), '## Bookmarks bar\n\n- [Example](https://example.com/)\n\n## Bookmarks bar / Reading\n\n- [News & views](https://example.org/news)\n\n## –\n\n- [Example again](https://example.com/)\n');
    eq(JSON.parse(await text((await run({ f: 'json' })).files[0]))[1], { title: 'News & views', url: 'https://example.org/news', folder: 'Bookmarks bar / Reading', added: '2023-11-15T22:13:20Z' });
    // Firefox puts a description between a folder and its list.
    r = await run({}, [new File(['<DL><p><DT><H3>F</H3>\n<DD>about\n<DL><p><DT><A HREF="http://a/">A</A>\n</DL><p></DL>'], 'b.html')]); eq(r.table.rows, [['A', 'http://a/', 'F', '']]);
    await fails(run({}, [new File(['<p>hello</p>'], 'a.html')]), /No bookmarks/);
  },
  'mbox-viewer': async ({ run, eq, text, fails }) => {
    let r = await run();
    eq(r.table.rows.map((x) => x.slice(0, 4)), [['2025-01-06 09:00', 'Anna Müller <anna@example.com>', 'ben@example.com', 'Café on Friday?'], ['2025-01-07 18:30', 'Ben <ben@example.com>', 'anna@example.com', 'Re: Friday']]); eq(r.rows.slice(0, 3).map((x) => x[1]), [2, '2025-01-06', '2025-01-07']);
    eq((await text(r.files[0])).split('\n')[2].startsWith('2025-01-07 18:30,Ben <ben@example.com>,anna@example.com,Re: Friday,'), true, 'csv');
    r = await run({ k: 1 }); eq(await text(r.files[1]), 'From: =?utf-8?Q?Anna_M=C3=BCller?= <anna@example.com>\nTo: ben@example.com\nSubject: =?utf-8?Q?Caf=C3=A9_on_Friday=3F?=\nDate: Mon, 6 Jan 2025 09:00:00 +0000\n\nShall we meet at ten?\nFrom what I hear, it is busy.\n\n', '>From is unescaped');
    r = await run({}, [new File(['From a@b.c Mon Jan  6 09:00:00 2025\r\nSubject: one\r\n\r\nFrom here on it is easy.\r\nFrom: not a header\r\n\r\nFrom b@c.d Tue Jan  7 09:00:00 2025\r\nSubject: =?iso-8859-1?Q?=E9t=E9?=\r\n =?iso-8859-1?Q?_2025?=\r\nFrom: x@y.z\r\n\r\nbody\r\n'], 'a')]);
    eq(r.table.rows.map((x) => x.slice(0, 4)), [['', '', '', 'one'], ['', 'x@y.z', '', 'été 2025']]);
    // 100 MB, 100,000 messages.
    const block = ('From a@b.c Mon Jan  6 09:00:00 2025\nFrom: a@b.c\nSubject: s\nDate: Mon, 6 Jan 2025 09:00:00 +0000\n\n' + 'x'.repeat(75) + '\n').repeat(100); const big = new File(Array(1000).fill(block + 'y'.repeat(100000 - block.length - 1) + '\n'), 'big.mbox');
    const t0 = performance.now(); r = await run({}, [big]); eq([r.rows[0][1], r.rows[3][1].copy, performance.now() - t0 < 10000], [100000, '100000000', true], '100 MB');
    await fails(run({ k: 9 }), /only 2 messages/); await fails(run({}, [new File(['hello\nworld\n'], 'a')]), /not an mbox/);
  },
  'gps-file-converter': async ({ run, eq, text, fails }) => {
    let r = await run(); const kml = await text(r.files[0]);
    eq(kml.includes('<Placemark><name>Car park</name><description>Pay at the machine</description><Point><coordinates>-3.0886,54.4609,70</coordinates></Point></Placemark>'), true, 'a KML point is lon,lat,alt');
    eq(kml.includes('<gx:Track><when>2025-05-03T09:00:00Z</when><when>2025-05-03T09:12:00Z</when><when>2025-05-03T09:25:00Z</when><gx:coord>-3.0886 54.4609 70</gx:coord>'), true, 'timed track');
    const k = new File(['<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Folder><Placemark><name>Oslo &amp; more</name><Point><coordinates>10.75,59.91,12</coordinates></Point></Placemark><Placemark><name>Path</name><LineString><coordinates>\n10.1,59.1,5 10.2,59.2,6\n10.3,59.3\n</coordinates></LineString></Placemark><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>0,0 1,0 1,1 0,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Folder></Document></kml>'], 'a.kml');
    r = await run({ to: 'geojson' }, [k]);
    eq(JSON.parse(await text(r.files[0])).features, [{ type: 'Feature', properties: { name: 'Oslo & more' }, geometry: { type: 'Point', coordinates: [10.75, 59.91, 12] } }, { type: 'Feature', properties: { name: 'Path' }, geometry: { type: 'LineString', coordinates: [[10.1, 59.1, 5], [10.2, 59.2, 6], [10.3, 59.3]] } }]); eq(/polygons/.test(r.note), true);
    let g = await text((await run({ to: 'gpx' }, [k])).files[0]);
    eq([g.includes('<wpt lat="59.91" lon="10.75"><ele>12</ele><name>Oslo &amp; more</name></wpt>'), g.includes('<trk><name>Path</name><trkseg><trkpt lat="59.1" lon="10.1"><ele>5</ele></trkpt><trkpt lat="59.2" lon="10.2"><ele>6</ele></trkpt><trkpt lat="59.3" lon="10.3"></trkpt></trkseg></trk>')], [true, true], 'KML to GPX');
    g = await text((await run({ to: 'gpx' }, [new File([JSON.stringify({ type: 'Feature', properties: { name: 'T', coordTimes: ['2025-01-01T00:00:00Z', '2025-01-01T00:01:00Z'] }, geometry: { type: 'LineString', coordinates: [[1, 2, 3], [1.5, 2.5, 4]] } })], 'a.geojson')])).files[0]);
    eq(g.includes('<trk><name>T</name><trkseg><trkpt lat="2" lon="1"><ele>3</ele><time>2025-01-01T00:00:00Z</time></trkpt><trkpt lat="2.5" lon="1.5"><ele>4</ele><time>2025-01-01T00:01:00Z</time></trkpt></trkseg></trk>'), true, 'GeoJSON is lon, lat');
    // There and back again gives the same file.
    const same = await text((await run({ to: 'gpx' })).files[0]);
    for (const to of ['kml', 'geojson']) eq(await text((await run({ to: 'gpx' }, [new File([await text((await run({ to })).files[0])], 'a')])).files[0]), same, 'round trip by ' + to);
    eq((await text((await run({ to: 'gpx' }, [new File(['<gpx><rte><name>R</name><rtept lat="1" lon="2"/><rtept lat="3" lon="4"/></rte></gpx>'], 'a')])).files[0])).includes('<rte><name>R</name><rtept lat="1" lon="2"></rtept><rtept lat="3" lon="4"></rtept></rte>'), true, 'route');
    await fails(run({}, [new File(['<a/>'], 'a')]), /not a GPX, KML or GeoJSON/); await fails(run({}, [new File(['x<'], 'a')]), /not a GPX/); await fails(run({}, [new File(['<gpx/>'], 'a')]), /No places/);
  },
  'torrent-file-viewer': async ({ run, eq, fails }) => {
    const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0)); const sha = async (s, k = 'SHA-1') => Array.from(new Uint8Array(await crypto.subtle.digest(k, bytes(s))), (x) => x.toString(16).padStart(2, '0')).join('');
    const info = 'd6:lengthi300000e4:name5:a.bin12:piece lengthi262144e6:pieces40:' + 'x'.repeat(20) + '\u00ff'.repeat(20) + 'e';
    let r = await run({}, [new File([bytes('d8:announce20:http://t.example/ann13:creation datei1700000000e4:info' + info + '8:url-list0:e')], 'a.torrent')]); let v = Object.fromEntries(r.rows);
    // The hash is from Node's crypto, worked out apart from the page.
    eq([await sha(info), v['Info hash']], ['930a0c57167a784f8d5ddb27f85d73d1d8602d96', '930a0c57167a784f8d5ddb27f85d73d1d8602d96'], 'info hash');
    eq([v.Name, v['Total size'].copy, v.Files, v['Piece size'].copy, v.Pieces, v.Created, v.Private, v.Format], ['a.bin', '300000', 1, '262144', 2, '2023-11-14 22:13:20 UTC', 'No', 'BitTorrent version 1']);
    eq(r.text, 'magnet:?xt=urn:btih:930a0c57167a784f8d5ddb27f85d73d1d8602d96&dn=a.bin&tr=http%3A%2F%2Ft.example%2Fann');
    r = await run(); v = Object.fromEntries(r.rows); eq([r.table.rows.map((x) => [x[0], x[1].copy]), v.Pieces, v.Trackers, v.Comment], [[['photos/lake.jpg', '1048576'], ['readme.txt', '2048']], 5, 'udp://tracker.example.org:6969/announce, https://tracker.example.net/announce', 'Photos from the lake']);
    const two = 'd9:file treed5:b.txtd0:d6:lengthi5e11:pieces root32:' + 'r'.repeat(32) + 'eee6:lengthi5e12:meta versioni2e4:name5:b.txt12:piece lengthi16384e6:pieces20:' + 'p'.repeat(20) + 'e';
    r = await run({}, [new File([bytes('d4:info' + two + 'e')], 'b.torrent')]); v = Object.fromEntries(r.rows);
    eq([v.Format, v['Info hash'], v['Info hash, version 2'], r.text], ['Hybrid: BitTorrent version 1 and 2', '389ebee5c6dc13ef429456b4edf27add9c03fe17', '3482a413d643a7556bfe0eb44b02525a32e12ff65fd70e60131ad18b9c5baff3', 'magnet:?xt=urn:btih:389ebee5c6dc13ef429456b4edf27add9c03fe17&xt=urn:btmh:12203482a413d643a7556bfe0eb44b02525a32e12ff65fd70e60131ad18b9c5baff3&dn=b.txt']);
    await fails(run({}, [new File(['hello'], 'a.torrent')]), /not a torrent/); await fails(run({}, [new File(['d4:spam4:eggse'], 'a')]), /not a torrent/); await fails(run({}, [new File(['d4:infod4:name1:a'], 'a')]), /not a torrent/);
  },
  'odt-to-text': async ({ run, eq, pack, fails }) => {
    const r = await run(); eq([r.text, r.rows[0][1]], ['Minutes\nWe met on Monday.\nEveryone came.\n- Book the room\n- Send the notes\nItem\tCost\nRoom\t40\n', 17]);
    const T = 'xmlns:office="o" xmlns:text="t" xmlns:table="b"';
    eq((await run({}, [await pack({ 'content.xml': `<office:document-content ${T}><office:body><office:text><text:tracked-changes><text:changed-region><text:deletion><text:p>gone</text:p></text:deletion></text:changed-region></text:tracked-changes><text:section><text:p>a<text:s text:c="3"/>b<text:tab/>c<text:note><text:note-citation>1</text:note-citation><text:note-body><text:p>foot</text:p></text:note-body></text:note></text:p></text:section><text:list><text:list-item><text:p>one</text:p><text:list><text:list-item><text:p>two</text:p></text:list-item></text:list></text:list-item></text:list></office:text></office:body></office:document-content>` }, 'a.odt')])).text, 'a   b\tc\n- one\n  - two\n');
    eq((await run({}, [new File([`<office:document ${T}><office:body><office:text><text:p>flat</text:p></office:text></office:body></office:document>`], 'a.fodt')])).text, 'flat\n', 'flat file');
    await fails(run({}, [await pack({ a: 'b' }, 'a.odt')]), /not an OpenDocument/); await fails(run({}, [new File(['hello'], 'a.odt')]), /not a/);
  },
  'opml-converter': async ({ run, eq, fails }) => {
    let r = await run();
    eq(r.text, 'Title,Feed address,Site,Folder\nExample News,https://example.com/feed.xml,https://example.com/,News\nScience & Nature,https://example.org/science/rss,https://example.org/science,News\nA Podcast,https://example.net/podcast.rss,,\n'); eq(r.rows.map((x) => x[1]), [3, 1, 0]);
    eq((await run({ f: 'txt' })).text, 'https://example.com/feed.xml\nhttps://example.org/science/rss\nhttps://example.net/podcast.rss\n');
    eq((await run({ f: 'md' })).text, '## News\n\n- [Example News](https://example.com/feed.xml)\n- [Science & Nature](https://example.org/science/rss)\n\n## –\n\n- [A Podcast](https://example.net/podcast.rss)\n');
    r = await run({}, [new File(['<opml><body><outline title="A"><outline text="B"><outline title="T" text="ignored" xmlurl="http://x/f" /><outline text="T2" xmlUrl="http://x/f"/></outline></outline></body></opml>'], 'a.opml')]);
    eq([r.table.rows, r.rows.map((x) => x[1])], [[['T', 'http://x/f', '', 'A / B'], ['T2', 'http://x/f', '', 'A / B']], [2, 2, 1]]);
    await fails(run({}, [new File(['<rss/>'], 'a')]), /not an OPML/); await fails(run({}, [new File(['x<'], 'a')]), /not an OPML/); await fails(run({}, [new File(['<opml><body><outline text="x"/></body></opml>'], 'a')]), /No feeds/);
  },
  'font-file-info': async ({ run, eq, fails }) => {
    let v = Object.fromEntries((await run()).rows);
    eq([v.Family, v.Style, v['Full name'], v.Version, v.Designer, v.Licence, v.Copyright, v.Format, v.Glyphs, v['Units per em'], v.Weight, v.Width, v['Variable font'], v.Tables], ['Sample Sans', 'Bold', 'Sample Sans Bold', 'Version 1.002', 'A. Designer', 'SIL Open Font License 1.1', 'Copyright 2025 The Sample Authors', 'TrueType (TTF), TrueType outlines', 3, 1000, '700 (Bold)', 'Normal', 'Yes: wght 100–900 (default 400)', 'OS/2, fvar, head, maxp, name']);
    // A font built here byte by byte: a German Windows name beats the Mac Roman one, which fills in what is missing.
    const u16 = (...n) => n.flatMap((x) => [(x >> 8) & 255, x & 255]); const u32 = (n) => u16(Math.floor(n / 65536), n % 65536); const tag = (s) => [...s].map((c) => c.charCodeAt(0));
    const name = [...u16(0, 3, 42), ...u16(1, 0, 0, 1, 4, 0), ...u16(1, 0, 0, 2, 4, 0), ...u16(3, 1, 0x407, 1, 8, 4), 0x43, 0x61, 0x66, 0x8e, ...u16(0x5a, 0xfc, 0x72, 0x69)];
    const head = Array(54).fill(0); head.splice(18, 2, ...u16(2048)); const os2 = Array(78).fill(0); os2.splice(4, 4, ...u16(350, 3));
    const tabs = [['CFF ', [1, 0, 4, 1]], ['OS/2', os2], ['head', head], ['maxp', [...u32(0x5000), ...u16(1234)]], ['name', name]];
    let at = 12 + tabs.length * 16; const dir = tabs.flatMap(([t, d]) => { const r = [...tag(t), ...u32(0), ...u32(at), ...u32(d.length)]; at += d.length; return r; });
    const otf = new Uint8Array([...tag('OTTO'), ...u16(tabs.length, 0, 0, 0), ...dir, ...tabs.flatMap(([, d]) => d)]);
    v = Object.fromEntries((await run({}, [new File([otf], 'a.otf')])).rows);
    eq([v.Family, v.Style, v.Format, v.Glyphs, v['Units per em'], v.Weight, v.Width, v['Variable font'], v.Tables], ['Züri', 'Café', 'OpenType (OTF), PostScript (CFF) outlines', 1234, 2048, '350', 'Condensed', 'No', 'CFF, OS/2, head, maxp, name']);
    // The same tables in a WOFF, packed with zlib.
    const z = await (await import('/src/utils/zip.ts')).loadZip(); const packed = tabs.map(([t, d]) => { const c = [...z.zlibSync(new Uint8Array(d))]; return [t, c.length < d.length ? c : d, d.length]; });
    at = 44 + packed.length * 20; const wdir = packed.flatMap(([t, c, n]) => { const r = [...tag(t), ...u32(at), ...u32(c.length), ...u32(n), ...u32(0)]; at += c.length; return r; });
    v = Object.fromEntries((await run({}, [new File([new Uint8Array([...tag('wOFF'), ...tag('OTTO'), ...u32(0), ...u16(packed.length, 0), ...Array(28).fill(0), ...wdir, ...packed.flatMap(([, c]) => c)])], 'a.woff')])).rows);
    eq([v.Family, v.Style, v.Format, v.Glyphs, v['Units per em'], v.Weight], ['Züri', 'Café', 'WOFF, PostScript (CFF) outlines', 1234, 2048, '350'], 'woff');
    const r = await run({}, [new File([new Uint8Array([...tag('wOF2'), 0, 1, 0, 0, ...u32(0), ...u16(11, 0), ...u32(123456), ...Array(28).fill(0)])], 'a.woff2')]);
    eq([r.rows[0][1], r.rows[1][1], r.rows[2][1], r.rows[3][1].copy, /Brotli/.test(r.note)], ['WOFF2', 'TrueType', 11, '123456', true], 'woff2');
    await fails(run({}, [new File(['hello, this is not a font file at all'], 'a.ttf')]), /not a font/); await fails(run({}, [new File([otf.slice(0, 100)], 'a.otf')]), /damaged/);
  },
  'video-frame-extractor': async ({ run, pixels, at, eq, near, specs, fails }) => {
    // The sample is red (#c0392b) for its first second and blue (#2980b9) after it; video coding shifts colours a little.
    const files = await specs['video-frame-extractor'].files.sample();
    let r = await run({ m: 'at', t: '0.3, 0:01.7', f: 'png' }, files); eq(r.files.map((x) => x.name), ['sample-0.30s.png', 'sample-1.70s.png']);
    let p = await pixels(r.files[0]); eq([p.width, p.height], [320, 180]); near(at(p, 300, 20)[0], 192, 25, 'red at 0.3 s'); near(at(p, 300, 20)[2], 43, 25, 'red at 0.3 s');
    p = await pixels(r.files[1]); near(at(p, 300, 20)[0], 41, 25, 'blue at 1.7 s'); near(at(p, 300, 20)[2], 185, 25, 'blue at 1.7 s');
    r = await run({ e: 0.5 }, files); eq([r.files.length >= 4 && r.files.length <= 5, r.files[0].blob.type, r.files[1].name], [true, 'image/jpeg', 'sample-0.50s.jpg'], 'every half second');
    await fails(run({ m: 'at', t: '99' }, files), /no picture at 99 seconds/); await fails(run({ m: 'at', t: 'soon' }, files), /is not a time/); await fails(run({}, [new File(['not a video'], 'a.mp4', { type: 'video/mp4' })]), /cannot play/);
  },
  'markdown-to-docx': async ({ run, eq, fails }) => {
    const open = async (r) => { const z = (await (await import('/src/utils/zip.ts')).loadZip()).unzipSync(new Uint8Array(await r.files[0].blob.arrayBuffer())); return Object.fromEntries(Object.entries(z).map(([k, v]) => [k, new TextDecoder().decode(v)])); };
    const dom = (x) => new DOMParser().parseFromString(x, 'application/xml');
    // The text of each paragraph, whatever runs it was cut into.
    const paras = (x) => [...dom(x).getElementsByTagName('w:p')].map((p) => [...p.getElementsByTagName('*')].map((e) => (e.localName === 't' ? e.textContent : e.localName === 'br' ? '\n' : '')).join(''));
    let r = await run(); let z = await open(r); let d = z['word/document.xml'];
    eq([r.files[0].name, r.rows.slice(1).map((x) => x[1])], ['plan.docx', [2, 1, 1, 1]]);
    eq(Object.keys(z).sort(), ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/numbering.xml', 'word/styles.xml']);
    eq(Object.values(z).map((x) => dom(x).querySelector('parsererror') === null), [true, true, true, true, true, true], 'well formed');
    eq(['<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t xml:space="preserve">Project plan</w:t></w:r></w:p>', '<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t xml:space="preserve">Steps</w:t></w:r></w:p>', '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">bold</w:t></w:r>', '<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">italic</w:t></w:r>', '<w:r><w:rPr><w:strike/></w:rPr><w:t xml:space="preserve">struck</w:t></w:r>', '<w:r><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/></w:rPr><w:t xml:space="preserve">code</w:t></w:r>', '<w:hyperlink r:id="rId3" w:history="1"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr><w:t xml:space="preserve">link</w:t></w:r></w:hyperlink>', '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t xml:space="preserve">Check it</w:t></w:r></w:p><w:p><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="2"/></w:numPr></w:pPr><w:r><w:t xml:space="preserve">Spelling</w:t></w:r></w:p>', '<w:p><w:pPr><w:pStyle w:val="Quote"/></w:pPr><w:r><w:t xml:space="preserve">Keep it short.</w:t></w:r></w:p>', '<w:tbl><w:tblPr><w:tblW w:w="9026" w:type="dxa"/><w:tblBorders><w:top w:val="single"', '<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t xml:space="preserve">3</w:t></w:r></w:p>', '<w:pBdr><w:bottom w:val="single"', '<w:p><w:pPr><w:pStyle w:val="CodeBlock"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/></w:rPr><w:t xml:space="preserve">const total = 3 + 1;</w:t></w:r></w:p>', 'Chart of the plan', '<w:pgSz w:w="11906" w:h="16838"/>'].filter((x) => !d.includes(x)), [], 'document.xml');
    eq(z['word/_rels/document.xml.rels'].includes('<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com/docs?a=1&amp;b=2" TargetMode="External"/>'), true, 'the link is a relationship');
    eq(['<w:num w:numId="1"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>', '<w:num w:numId="2"><w:abstractNumId w:val="0"/></w:num>', '<w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/>', '<w:numFmt w:val="bullet"/>'].filter((x) => !z['word/numbering.xml'].includes(x)), [], 'numbering.xml');
    eq(['styleId="Heading1"><w:name w:val="heading 1"/>', 'styleId="Heading6"', 'styleId="Hyperlink"'].filter((x) => !z['word/styles.xml'].includes(x)), [], 'styles.xml');
    r = await run({ p: 'letter' }, [new File(['A & B < C\n===\n\nx  \ny `a<b&c` [u](#top) &copy; &#65;\nz\n\n- [x] done\n\n5. five\n\n   more\n'], 'n.md')]); z = await open(r); d = z['word/document.xml'];
    eq(dom(d).querySelector('parsererror'), null); eq(paras(d), ['A & B < C', 'x\ny a<b&c u © A z', '☑ done', 'five', 'more']);
    eq(['<w:pStyle w:val="Heading1"/>', '<w:startOverride w:val="5"/>', '<w:pgSz w:w="12240" w:h="15840"/>', '<w:p><w:pPr><w:ind w:left="720"/></w:pPr><w:r><w:t xml:space="preserve">more</w:t></w:r></w:p>'].filter((x) => !(d + z['word/numbering.xml']).includes(x)), [], 'second file'); eq(d.includes('<w:hyperlink'), false, 'no link to a place in the same file');
    await fails(run({}, [new File(['  \n'], 'a.md')]), /empty/);
  },
  'docx-to-markdown': async ({ run, eq, pack, fails }) => {
    // The sample is what the Markdown to Word tool makes of its own sample, so this is the way there and back.
    let r = await run();
    eq(r.text, '# Project plan\n\nThis plan has **bold**, *italic*, ~~struck~~ and `code` text, and a [link](https://example.com/docs?a=1&b=2).\n\n## Steps\n\n1. Write the draft\n2. Check it\n    - Spelling\n    - Numbers\n3. Send it\n\n> Keep it short.\n\n| Task | Days |\n| --- | ---: |\n| Draft | 3 |\n| Review | 1 |\n\n---\n\n```\nconst total = 3 + 1;\n```\n\nChart of the plan\n');
    eq([r.file, r.rows.slice(1).map((x) => x[1])], ['plan.md', [2, 1, 0]]);
    const p = (x, pr = '') => `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${x}</w:p>`; const t = (x, pr = '') => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${x}</w:t></w:r>`; const li = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="4"/></w:numPr>';
    r = await run({}, [await pack({
      'word/document.xml': `<w:document xmlns:w="w" xmlns:r="r"><w:body>${p(t('Über *uns*'), '<w:pStyle w:val="berschrift2"/>')}${p(`${t('Fett ', '<w:b/><w:i w:val="0"/>')}<w:r><w:t>a</w:t><w:br/><w:t>b</w:t></w:r><w:del><w:r><w:delText>gone</w:delText></w:r></w:del><w:hyperlink r:id="rId9">${t('site')}</w:hyperlink><w:r><w:drawing/></w:r>`)}${p(t('four'), li)}${p(t('five'), li)}${p(t('1. not a list'))}</w:body></w:document>`,
      'word/styles.xml': '<w:styles xmlns:w="w"><w:style w:styleId="berschrift2"><w:name w:val="heading 2"/></w:style></w:styles>',
      'word/_rels/document.xml.rels': '<Relationships><Relationship Id="rId9" Target="https://example.org/a b"/></Relationships>',
      'word/numbering.xml': '<w:numbering xmlns:w="w"><w:abstractNum w:abstractNumId="7"><w:lvl w:ilvl="0"><w:start w:val="4"/><w:numFmt w:val="lowerLetter"/></w:lvl></w:abstractNum><w:num w:numId="4"><w:abstractNumId w:val="7"/></w:num></w:numbering>',
    }, 'a.docx')]);
    eq(r.text, '## Über \\*uns\\*\n\n**Fett** a  \nb[site](<https://example.org/a b>)![image]()\n\n4. four\n5. five\n\n1\\. not a list\n'); eq(r.rows[3][1], 1, 'pictures');
    await fails(run({}, [await pack({ a: 'b' }, 'a.docx')]), /not a Word/);
  },
  'csv-to-ics': async ({ run, eq, text, fails }) => {
    const ics = async (o, csv) => (await text((await run(o, csv === undefined ? undefined : [new File([csv], 'e.csv')])).files[0])).replace(/^UID:.*$/gm, 'UID').replace(/^DTSTAMP:\d{8}T\d{6}Z$/gm, 'STAMP');
    const wrap = (...e) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//XUtil//CSV to ICS//EN', 'CALSCALE:GREGORIAN', ...e.flatMap((x) => ['BEGIN:VEVENT', 'UID', 'STAMP', ...x, 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n');
    eq(await ics({}), wrap(['DTSTART:20250310T090000', 'DTEND:20250310T103000', 'SUMMARY:Team meeting', 'DESCRIPTION:Agenda: budget\\, hiring', 'LOCATION:Room 4'], ['DTSTART;VALUE=DATE:20250418', 'DTEND;VALUE=DATE:20250419', 'SUMMARY:Public holiday']));
    eq(await ics({ z: 'utc', d: 'mdy' }, 'title,START DATE,start_time,End Date,End Time,Notes\n"a;b\nc",12/31/2025,11:30 PM,1/1/2026,12:15 am,\n\nTrip,2/28/2024,,3/1/2024,,\n'), wrap(['DTSTART:20251231T233000Z', 'DTEND:20260101T001500Z', 'SUMMARY:a\\;b\\nc'], ['DTSTART;VALUE=DATE:20240228', 'DTEND;VALUE=DATE:20240302', 'SUMMARY:Trip']));
    eq(await ics({}, 'Summary,Start,End\nCall,2025-06-01T10:00:00+02:00,2025-06-01T11:00Z\nDay,2025-06-02,\nLocal,2025-06-03 08:15,\n'), wrap(['DTSTART:20250601T080000Z', 'DTEND:20250601T110000Z', 'SUMMARY:Call'], ['DTSTART;VALUE=DATE:20250602', 'DTEND;VALUE=DATE:20250603', 'SUMMARY:Day'], ['DTSTART:20250603T081500', 'SUMMARY:Local']));
    // Folded at 75 octets, never inside a character.
    const lines = (await ics({}, `Subject,Start Date\n${'é'.repeat(60)},2025-01-02\n`)).split('\r\n'); const i = lines.findIndex((l) => l.startsWith('SUMMARY:'));
    eq([lines[i], lines[i + 1]], [`SUMMARY:${'é'.repeat(33)}`, ` ${'é'.repeat(27)}`]); eq(lines.every((l) => new TextEncoder().encode(l).length <= 75), true);
    await fails(run({}, [new File(['Subject,Start Date\nA,31/02/2025\n'], 'e.csv')]), /Row 2: the column “Start Date” holds “31\/02\/2025”/);
    await fails(run({}, [new File(['Subject,Start Date,Start Time\nA,2025-01-01,09:00\nB,2025-01-02,25:00\n'], 'e.csv')]), /Row 3: the column “Start Time”/);
    await fails(run({}, [new File(['Subject,Start Date,End Date\nA,2025-01-05,2025-01-04\n'], 'e.csv')]), /Row 2: the event ends before/);
    await fails(run({}, [new File(['a,b\n1,2\n'], 'e.csv')]), /name the columns/);
  },
  'access-log-analyzer': async ({ run, eq, fails }) => { let r = await run(); const v = Object.fromEntries(r.rows); eq([v.Requests, v.Addresses, v['Errors (4xx and 5xx)'], v['From bots'], v.Sent.copy, v.Days], [40, 4, 10, 8, '47800', '10 Oct 2025']); r = await run({ b: '1' }); eq(r.rows[0][1], 32); r = await run({ q: 'missing' }); eq(r.rows[0][1], 10); r = await run({}, [new File(['::1 - bob [01/Jan/2025:00:00:01 +0100] "GET /a?b=1 HTTP/2.0" 200 -\nrubbish\n'], 'a')]); eq([r.table.rows[0].slice(0, 3), r.note], [['Page', '/a', 1], '1 lines were not understood and are left out.']); await fails(run({}, [new File(['x'], 'a')]), /No line has/); },
};
