// Known answers for the MP3 tools. Each MP3 is decoded again by the browser's own decoder, and its frame
// headers are read here by hand (ISO 11172-3, 2.4.2.3): FF FB 90 is MPEG-1 layer III at 128 kbps and 44,100 Hz.
// The `hear` helper reads the rate from a WAV header, so an MP3 is decoded at the rate its own header names.
export default {
  'audio-to-mp3': async ({ run, sound, sine, tone, raw, eq, near, fails }) => {
    const listen = async (f, rate) => { const a = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await f.blob.arrayBuffer()); return { n: a.length, ch: Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i)) }; };
    const top = (x) => { let m = 0; for (let i = 5000; i < x.length - 5000; i++) m = Math.max(m, Math.abs(x[i])); return m; };
    const hz = (x, rate) => tone(x.subarray(5000, x.length - 5000), rate);
    // The encoder adds its delay of 576 samples and fills the last frame, so up to three frames more than went in.
    const long = (n, want, what) => eq(n >= want && n <= want + 3 * 1152, true, what + ' is ' + n + ' samples long, want ' + want);
    // Every frame starts with the same header where the last one ended: 144 × bitrate ÷ rate bytes, one more when padded.
    const frames = (b, kbps, rate) => { let [i, n] = [0, 0]; while (i < b.length) { if (b[i] !== 0xff || b[i + 1] !== 0xfb || b[i + 2] >> 2 !== b[2] >> 2) return 'no frame at byte ' + i; i += Math.floor((144000 * kbps) / rate) + ((b[i + 2] >> 1) & 1); n++; } return i === b.length ? n : 'cut off'; };
    // The encoder's presets turn the sound down so that peaks do not clip: to 0.95 up to 160 kbps, 0.97 at 192 and not at all from 256 (LAME presets.c, column "scale").
    const pair = sound(2, (t, c) => (c ? 0.2 : 0.6) * Math.sin(2 * Math.PI * 440 * t), 44100, 2);

    let r = await run({ b: 128 }, [pair]); let b = await raw(r.files[0]); let a = await listen(r.files[0], 44100);
    eq([...b.subarray(0, 3), b[3] >> 6], [0xff, 0xfb, 0x90, 0], 'MPEG-1 layer III, 128 kbps, 44,100 Hz, stereo');
    eq([r.files[0].name, r.files[0].blob.type, r.note], ['test.mp3', 'audio/mpeg', undefined]);
    near(b.length, 32000, 1300, '2 seconds at 128 kbps are 32 KB'); eq(frames(b, 128, 44100) * 1152 >= 88200 + 576, true, 'frames ' + frames(b, 128, 44100));
    eq(a.ch.length, 2); long(a.n, 88200, '128 kbps'); near(hz(a.ch[0], 44100), 440, 0.5, 'tone'); near(top(a.ch[0]), 0.6 * 0.95, 0.01, 'left'); near(top(a.ch[1]), 0.2 * 0.95, 0.01, 'right');
    eq([r.table.rows.length, ...r.table.rows[0].slice(0, 2), r.table.rows[0][2].copy, ...r.table.rows[0].slice(3)], [1, 'test.wav', '0:02.00', String(b.length), 128, 44100, 2]);

    // The size follows the bitrate: 2 seconds are bitrate × 250 bytes, and up to three frames (4 per cent) more.
    for (const [k, third] of [[192, 0xb0], [256, 0xd0], [320, 0xe0]]) { b = await raw((await run({ b: k }, [pair])).files[0]); eq([b[1], b[2] & 0xfc], [0xfb, third], k + ' kbps'); eq(b.length >= k * 250 && b.length <= k * 260, true, k + ' kbps gave ' + b.length + ' bytes'); eq(typeof frames(b, k, 44100), 'number', k + ' kbps ' + frames(b, k, 44100)); }

    // 96 kbps in stereo: the encoder itself goes down to 32,000 Hz, and the tool says so.
    r = await run({ b: 96 }, [pair]); b = await raw(r.files[0]); a = await listen(r.files[0], 32000);
    eq([...b.subarray(0, 3), b[3] >> 6, /stereo at 32,000 Hz/.test(r.note), ...r.table.rows[0].slice(3)], [0xff, 0xfb, 0x78, 0, true, 96, 32000, 2]); near(b.length, 24000, 1000); long(a.n, 64000, '96 kbps'); near(hz(a.ch[0], 32000), 440, 0.5, '96 kbps tone'); near(top(a.ch[0]), 0.6 * 0.95, 0.01, '96 kbps level');

    // Mono mixes both sides: (0.6 + 0.2) ÷ 2.
    r = await run({ b: 96, c: 1 }, [pair]); b = await raw(r.files[0]); a = await listen(r.files[0], 44100);
    eq([...b.subarray(0, 3), b[3] >> 6, r.note, ...r.table.rows[0].slice(3)], [0xff, 0xfb, 0x70, 3, undefined, 96, 44100, 1]); eq(a.ch.length, 1); long(a.n, 88200, 'mono'); near(top(a.ch[0]), 0.4 * 0.95, 0.01, 'mono level'); near(hz(a.ch[0], 44100), 440, 0.5);

    // A rate that is asked for. Below 32,000 Hz the file is MPEG-2 (FF F3), which stops at 160 kbps.
    for (const [rate, o, head, kbps] of [[48000, { b: 192 }, [0xff, 0xfb, 0xb4], 192], [32000, { b: 192 }, [0xff, 0xfb, 0xb8], 192], [22050, { b: 192 }, [0xff, 0xf3, 0xe0], 160], [16000, { b: 96, c: 1 }, [0xff, 0xf3, 0xa8], 96]]) {
      r = await run({ ...o, r: rate }, [pair]); b = await raw(r.files[0]); a = await listen(r.files[0], rate);
      eq([...b.subarray(0, 3).map((x, i) => (i === 2 ? x & 0xfc : x)), /at most 160 kbps/.test(r.note), ...r.table.rows[0].slice(3, 5)], [...head, kbps !== o.b, kbps, rate], rate + ' Hz'); long(a.n, 2 * rate, rate + ' Hz'); near(hz(a.ch[0], rate), 440, 1, rate + ' Hz tone'); near(top(a.ch[0]), o.c ? 0.4 * 0.95 : 0.6 * (kbps > 160 ? 0.97 : 0.95), 0.015, rate + ' Hz level');
    }
    // Treble survives a change of rate: 10,000 Hz at 0.5 is still 0.5 at 32,000 Hz. The resample helper in src/utils/sound.ts, which averages neighbouring samples, leaves 0.38.
    r = await run({ b: 320, r: 32000 }, [sound(2, sine(10000))]); a = await listen(r.files[0], 32000); near(top(a.ch[0]), 0.5, 0.02, 'treble after a change of rate');
    // As in the file: 22,050 Hz stays, 8,000 Hz goes up to 16,000 and 96,000 Hz comes down to 48,000.
    for (const [from, to, head] of [[22050, 22050, [0xff, 0xf3, 0xc0]], [8000, 16000, [0xff, 0xf3, 0xc8]], [96000, 48000, [0xff, 0xfb, 0x94]]]) {
      r = await run({ b: 128 }, [sound(1, sine(440), from)]); b = await raw(r.files[0]); a = await listen(r.files[0], to);
      eq([...b.subarray(0, 3).map((x, i) => (i === 2 ? x & 0xfc : x)), b[3] >> 6, r.table.rows[0][4]], [...head, 3, to], from + ' Hz in'); long(a.n, to, from + ' Hz in'); near(hz(a.ch[0], to), 440, 1, from + ' Hz in');
    }

    // Two files in one run, the loudest a file can hold, and six channels with a tone in the centre only, which the browser folds in at 0.7071.
    r = await run({}, [sound(1, sine(440)), new File([await sound(2, sine(880, 1)).arrayBuffer()], 'second song.wav')]);
    eq([r.files.map((f) => f.name), r.table.rows.map((x) => x.slice(0, 2)), r.table.rows.map((x) => x.slice(3))], [['test.mp3', 'second song.mp3'], [['test.wav', '0:01.00'], ['second song.wav', '0:02.00']], [[192, 44100, 1], [192, 44100, 1]]]);
    a = await listen(r.files[0], 44100); long(a.n, 44100, 'first'); near(hz(a.ch[0], 44100), 440, 0.5);
    a = await listen(r.files[1], 44100); long(a.n, 88200, 'second'); near(hz(a.ch[0], 44100), 880, 0.5, 'second tone'); near(top(a.ch[0]), 0.97, 0.02, 'full scale does not wrap round');
    r = await run({}, [sound(1, (t, c) => (c === 2 ? 0.5 * Math.sin(2 * Math.PI * 440 * t) : 0), 44100, 6)]); a = await listen(r.files[0], 44100);
    eq([a.ch.length, r.table.rows[0][5]], [2, 2]); near(top(a.ch[0]), 0.5 * Math.SQRT1_2 * 0.97, 0.01, 'centre on the left'); near(top(a.ch[1]), 0.5 * Math.SQRT1_2 * 0.97, 0.01, 'centre on the right');

    // The sample: 8 seconds at 192 kbps are 192 KB.
    r = await run(); eq(r.table.rows[0].slice(0, 2), ['sample.wav', '0:08.00']); near(r.files[0].blob.size, 192000, 2500, 'sample'); long((await listen(r.files[0], 44100)).n, 352800, 'sample');
    await fails(run({}, [new File(['hello'], 'a.wav')]), /cannot read “a\.wav”/);
  },
  'video-to-mp3': async ({ run, specs, sound, tone, raw, eq, near, fails }) => {
    const listen = async (f, rate) => { const a = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await f.blob.arrayBuffer()); return { n: a.length, ch: Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i)) }; };
    const top = (x) => { let m = 0; for (let i = 5000; i < x.length - 5000; i++) m = Math.max(m, Math.abs(x[i])); return m; };
    const hz = (x, rate) => tone(x.subarray(5000, x.length - 5000), rate);
    const long = (n, want, what) => eq(n >= want && n <= want + 3 * 1152, true, what + ' is ' + n + ' samples long, want ' + want);
    const rows = (r) => Object.fromEntries(r.rows.map(([k, v]) => [k, v.copy ?? v]));

    // The sample is an MP4 with H.264 and AAC, made with ffmpeg: 2 seconds, mono, 440 Hz at 0.3. ffmpeg's own decoder gives 88,200 samples, 440.0 Hz and peaks of 0.299 to 0.304.
    const [video] = await specs['video-to-mp3'].files.sample(); const bytes = new Uint8Array(await video.arrayBuffer());
    eq([video.name, video.type, video.size, String.fromCharCode(...bytes.subarray(4, 8))], ['sample.mp4', 'video/mp4', 4033, 'ftyp']);
    const shown = document.createElement('video'); shown.muted = true; eq(await new Promise((ok) => { shown.onloadedmetadata = () => ok([shown.videoWidth, shown.videoHeight, Math.round(shown.duration * 10) / 10]); shown.onerror = () => ok('no picture'); shown.src = URL.createObjectURL(video); }), [160, 90, 2], 'the sample has a picture');
    let r = await run(); let b = await raw(r.files[0]); let a = await listen(r.files[0], 44100); const whole = a.n;
    eq([...b.subarray(0, 3), b[3] >> 6, r.files[0].blob.type, r.files[0].name, r.note], [0xff, 0xfb, 0xb0, 3, 'audio/mpeg', 'sample.mp3', undefined], 'MPEG-1 layer III, 192 kbps, 44,100 Hz, mono');
    near(whole / 44100, 2, 0.1, 'length of the sample'); near(hz(a.ch[0], 44100), 440, 0.5, 'tone of the sample'); near(top(a.ch[0]), 0.3 * 0.97, 0.01, 'level of the sample'); eq(a.ch.length, 1);
    eq([rows(r).Bitrate, rows(r)['Sample rate'], rows(r).Channels, rows(r).Size, rows(r).Length.slice(0, 6)], ['192', '44100', 1, String(b.length), '0:02.0']); near(b.length, 48000, 2000, '2 seconds at 192 kbps are 48 KB');
    // Only a part of it.
    r = await run({ a: 0.5, z: 1.5 }, [video]); a = await listen(r.files[0], 44100); long(a.n, 44100, 'one second of the video'); eq(rows(r).Length, '0:01.00'); near(hz(a.ch[0], 44100), 440, 0.5, 'part'); near(top(a.ch[0]), 0.3 * 0.97, 0.01, 'level of the part');
    r = await run({ a: 1 }, [video]); a = await listen(r.files[0], 44100); near(a.n, whole - 44100, 1152, 'from one second to the end');
    // 96 kbps in stereo goes to 32,000 Hz, so the file is read again at that rate and cut at the same seconds. In mono both sides are mixed.
    const pair = sound(3, (t, c) => (c ? 0.2 : 0.6) * Math.sin(2 * Math.PI * (t < 1 ? 440 : 880) * t), 44100, 2);
    r = await run({ b: 96, a: 1, z: 2.5 }, [pair]); b = await raw(r.files[0]); a = await listen(r.files[0], 32000);
    eq([...b.subarray(0, 3), b[3] >> 6, /stereo at 32,000 Hz/.test(r.note), rows(r).Length, rows(r)['Sample rate']], [0xff, 0xfb, 0x78, 0, true, '0:01.50', '32000']); long(a.n, 48000, '96 kbps part'); near(hz(a.ch[0], 32000), 880, 1, '96 kbps part'); near(top(a.ch[1]), 0.2 * 0.95, 0.01, 'right');
    r = await run({ c: 1, z: 1 }, [pair]); b = await raw(r.files[0]); a = await listen(r.files[0], 44100); eq([b[3] >> 6, a.ch.length, rows(r).Channels], [3, 1, 1]); near(top(a.ch[0]), 0.4 * 0.97, 0.01, 'mono level'); near(hz(a.ch[0], 44100), 440, 1, 'mono');

    // A cut at known places: two seconds of 440 Hz, then two of 880 Hz. The third second holds only 880 Hz.
    const two = sound(4, (t) => 0.5 * Math.sin(2 * Math.PI * (t < 2 ? 440 : 880) * t));
    r = await run({ a: 2, z: 3 }, [two]); a = await listen(r.files[0], 44100); long(a.n, 44100, 'third second'); near(hz(a.ch[0], 44100), 880, 1, 'third second');
    r = await run({ a: 0.5, z: 1.75 }, [two]); a = await listen(r.files[0], 44100); long(a.n, 55125, 'first part'); near(hz(a.ch[0], 44100), 440, 1, 'first part'); eq(rows(r).Length, '0:01.25');
    r = await run({ z: 99 }, [two]); eq(rows(r).Length, '0:04.00', 'an end after the end is the end');
    // The bitrate sets the size: 4 seconds are bitrate × 500 bytes.
    for (const [k, third] of [[128, 0x90], [320, 0xe0]]) { b = await raw((await run({ b: k }, [two])).files[0]); eq([b[0], b[1], b[2] & 0xfc, b[3] >> 6], [0xff, 0xfb, third, 3], k + ' kbps, mono as in the file'); eq(b.length >= k * 500 && b.length <= k * 510, true, k + ' kbps gave ' + b.length + ' bytes'); }
    await fails(run({ a: 5 }, [two]), /only 0:04\.00 long/); await fails(run({ a: 3, z: 2 }, [two]), /after the start/);

    // A video without sound, recorded in this tab, and a file that is no video.
    const F = await import('/src/specs/filesMore.ts'); const [mute] = await F.default['video-frame-extractor'].files.sample();
    await fails(run({}, [mute]), /no sound track/); await fails(run({}, [new File(['hello'], 'a.mp4', { type: 'video/mp4' })]), /cannot play this video format/);
  },
};
