import { cut, mono, seconds, type Sound } from '../utils/sound';
import { base, clock, LOCAL, one, open, sampleFile, sampleSound } from './audioFiles';
import { num, select, unit, type Out, type Specs } from './engine';
import { size } from './files';

/** The rates at which the encoder holds 96 kbps or more: MPEG-1 and MPEG-2. Below 16,000 Hz it stops at 64 kbps. */
const RATES = [16000, 22050, 24000, 32000, 44100, 48000];
const KBPS = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]];
/** What a frame header says is written: MPEG-1 has the rates above 24,000 Hz, MPEG-2 half of them and MPEG-2.5 a quarter. */
const told = (b: Uint8Array) => { const v = (b[1] >> 3) & 3; return { kbps: KBPS[v === 3 ? 0 : 1][b[2] >> 4], rate: [44100, 48000, 32000][(b[2] >> 2) & 3] >> (v === 3 ? 0 : v === 2 ? 1 : 2) }; };
/** Lets the page draw and take clicks while a long file is encoded. */
const pause = (): Promise<void> => { const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler; return s?.yield ? s.yield() : new Promise((r) => setTimeout(r)); };

/** More than two channels become stereo the way the browser plays them, with centre and surround folded in. */
async function stereo(s: Sound): Promise<Sound> {
  const n = s.channels[0].length;
  const ctx = new OfflineAudioContext(2, n, s.rate);
  const all = ctx.createBuffer(s.channels.length, n, s.rate);
  s.channels.forEach((c, i) => all.copyToChannel(c, i));
  const play = new AudioBufferSourceNode(ctx, { buffer: all });
  play.connect(ctx.destination);
  play.start();
  const out = await ctx.startRendering();
  return { rate: s.rate, channels: [0, 1].map((i) => out.getChannelData(i) as Float32Array<ArrayBuffer>) };
}

/** The same file once more at another rate. The browser's decoder changes the rate more cleanly than averaging samples does. */
const reopen = async (f: File, rate: number): Promise<Sound> => {
  const a = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await f.arrayBuffer());
  return { rate, channels: Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i) as Float32Array<ArrayBuffer>) };
};

const BLOCK = 1152 * 16;
/** One file's sound, or the `part` of it, as an MP3 with a constant bitrate. The encoder is lamejs (LGPL-3.0, unchanged), a chunk of its own that is fetched from this site the first time it is needed. */
async function toMp3(f: File, src: Sound, s: Record<string, string>, part = (x: Sound) => x) {
  const { Mp3Encoder } = await import('@breezystack/lamejs').catch(() => { throw new Error('The MP3 encoder could not be loaded. Check your connection and try again.'); });
  const k = s.c === '1' ? 1 : Math.min(2, src.channels.length);
  const asked = Number(s.r ?? 0) || (RATES.find((r) => r >= src.rate) ?? 48000);
  // An encoder that is closed at once says which rate and bitrate it would write: 32,000 Hz for 96 kbps in stereo, and at most 160 kbps below 32,000 Hz.
  // Its own change of rate writes silence, so the sound is brought to that rate before it goes in.
  const { rate, kbps } = told(new Uint8Array(new Mp3Encoder(k, asked, Number(s.b)).flush()));
  let a = part(rate === src.rate ? src : await reopen(f, rate));
  a = k === 1 ? mono(a) : a.channels.length > 2 ? await stereo(a) : a;
  const enc = new Mp3Encoder(k, rate, kbps);
  const pcm = a.channels.map(() => new Int16Array(BLOCK));
  const parts: Uint8Array[] = [];
  const all = a.channels[0].length;
  let deadline = performance.now() + 50;
  for (let at = 0; at < all; at += BLOCK) {
    const n = Math.min(BLOCK, all - at);
    a.channels.forEach((c, i) => { for (let j = 0; j < n; j++) pcm[i][j] = Math.round(Math.max(-1, Math.min(1, c[at + j])) * 32767); });
    parts.push(enc.encodeBuffer(pcm[0].subarray(0, n), pcm[1]?.subarray(0, n)));
    if (performance.now() >= deadline) { await pause(); deadline = performance.now() + 50; }
  }
  parts.push(enc.flush());
  const notes = [rate !== asked ? 'At this bitrate the encoder writes stereo at 32,000 Hz, so that the bits go to the tones that matter. Choose mono or a higher bitrate to keep the rate.' : '', kbps !== Number(s.b) ? 'Below 32,000 Hz an MP3 holds at most 160 kbps, so that was used.' : ''];
  return { blob: new Blob(parts as BlobPart[], { type: 'audio/mpeg' }), kbps, rate, secs: seconds(a), channels: k, note: notes.filter(Boolean).join(' ') || undefined };
}

const bitrate = select('b', 'Bitrate', [['96', '96 kbps (speech)'], ['128', '128 kbps'], ['192', '192 kbps (music)'], ['256', '256 kbps'], ['320', '320 kbps (highest)']], '192');
const channels = select('c', 'Channels', [['0', 'As in the file'], ['1', 'Mono']]);
const AGAIN = 'MP3 leaves out a little each time it is written, so converting an MP3 or AAC file again cannot make it sound better.';
const TAGS = 'Tags such as title, artist and cover picture are not carried over.';

/** Whether the browser's player can open the picture of this file. */
const plays = (f: File) => new Promise<boolean>((ok) => {
  const url = URL.createObjectURL(f);
  const v = document.createElement('video');
  const done = (yes: boolean) => { clearTimeout(timer); URL.revokeObjectURL(url); ok(yes); };
  const timer = setTimeout(() => done(false), 15000);
  [v.muted, v.preload] = [true, 'metadata'];
  v.onloadedmetadata = () => done(v.videoWidth > 0);
  v.onerror = () => done(false);
  v.src = url;
});

/**
 * Two seconds of a plain picture with a tone of 440 Hz at 0.3: a real MP4 of 4 KB with H.264 and AAC, kept here as base64.
 * A recording made in the tab needs a running sound output, which the headless browser of the checks does not have. Made with
 * ffmpeg -f lavfi -i "color=c=0x1f7a99:s=160x90:r=2:d=2" -f lavfi -i "aevalsrc=0.3*sin(2*PI*440*t):s=44100:d=2" -c:v libx264 -preset veryslow -crf 30
 *   -pix_fmt yuv420p -profile:v baseline -g 4 -bsf:v filter_units=remove_types=6 -c:a aac -aac_coder fast -b:a 8k -ac 1 -movflags +faststart -map_metadata -1 -fflags +bitexact
 */
const SAMPLE = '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';
const sampleVideo = async () => [new File([Uint8Array.from(atob(SAMPLE), (c) => c.charCodeAt(0))], 'sample.mp4', { type: 'video/mp4' })];

const specs: Specs = {
  'audio-to-mp3': {
    files: { ...one, multiple: true, hint: 'WAV, M4A, OGG, FLAC or anything else your browser plays, up to 200 MB each.', sample: async () => [sampleFile('sample.wav', sampleSound(44100))] },
    fields: [bitrate, channels, select('r', 'Sample rate', [['0', 'As in the file'], ['48000', '48,000 Hz'], ['44100', '44,100 Hz'], ['32000', '32,000 Hz'], ['22050', '22,050 Hz'], ['16000', '16,000 Hz (speech)']])],
    run: async ({ files, s }) => {
      const rows: NonNullable<Out['table']>['rows'] = [];
      const out = [];
      const notes = new Set<string>();
      for (const f of files) {
        const r = await toMp3(f, await open(f), s);
        out.push({ name: `${base(f)}.mp3`, blob: r.blob });
        rows.push([f.name, clock(r.secs), size(r.blob.size), r.kbps, r.rate, r.channels]);
        if (r.note) notes.add(r.note);
      }
      return { files: out, table: { caption: 'Converted', head: ['File', 'Length', 'Size', 'kbps', 'Hz', 'Channels'], rows }, note: [...notes].join(' ') || undefined };
    },
    about: {
      seo: 'Audio to MP3 Converter: WAV, M4A, OGG, FLAC',
      intro: 'Convert WAV, M4A, OGG and FLAC files to MP3 in your browser at 96 to 320 kbps, in stereo or mono, several files at once and without an upload.',
      notes: [AGAIN, '192 kbps is a sensible choice for music and 96 kbps for speech. A minute at 192 kbps takes 1.4 MB.', TAGS, 'A WAV keeps its own sample rate where MP3 has it, and other rates go to the next one up. Every other format is read at 44,100 Hz.'],
      faq: [['Which bitrate should I choose?', '192 kbps suits music and 96 kbps suits speech. 320 kbps is the highest that MP3 allows and gives the largest files.'], ['Does a WAV or FLAC lose quality as an MP3?', 'Yes, a little. MP3 drops detail that is hard to hear, which is why the file gets so much smaller, and below 256 kbps the encoder also turns the volume down by 3 to 5 per cent so that peaks do not distort. Keep the original if you want to edit it later.'], LOCAL],
    },
  },
  'video-to-mp3': {
    // ponytail: the whole video and its decoded sound are held in memory, so about an hour of sound is the ceiling on a phone. Read it in pieces with WebCodecs and a demuxer if longer films matter.
    files: { accept: 'video/*,.mp4,.webm,.mov,.m4v,.mkv', label: 'Video', hint: 'MP4, WebM or MOV with sound, up to 500 MB.', maxMB: 500, sample: sampleVideo },
    fields: [bitrate, channels, num('a', 'Start (seconds)', 0, { min: 0, max: 1e6 }), num('z', 'End (seconds)', '', { min: 0, max: 1e6, optional: true, hint: 'Blank for the end of the video.' })],
    run: async ({ files: [f], s, n }) => {
      const all = await open(f).catch(async () => { throw new Error((await plays(f)) ? 'This video has no sound track that the browser can read.' : 'Your browser cannot play this video format. Convert it to MP4 or WebM first.'); });
      const long = seconds(all);
      const end = Number.isNaN(n.z) ? long : Math.min(long, n.z);
      if (n.a >= end) throw new Error(n.a >= long ? `The sound is only ${clock(long)} long. Start earlier.` : 'The end must come after the start.');
      const r = await toMp3(f, all, s, (x) => (n.a || end < long ? cut(x, n.a, end) : x));
      return { files: [{ name: `${base(f)}.mp3`, blob: r.blob }], rows: [['Length', clock(r.secs)], ['Size', size(r.blob.size)], ['Bitrate', unit(r.kbps, 'kbps')], ['Sample rate', unit(r.rate, 'Hz')], ['Channels', r.channels]], note: r.note };
    },
    about: {
      seo: 'Video to MP3 Converter: Extract Audio from MP4',
      intro: 'Take the sound out of an MP4, WebM or MOV video and save it as an MP3 in your browser, whole or only the part between two times, without an upload.',
      notes: ['Your browser reads the sound track at 44,100 Hz, and it is written as an MP3 with a constant bitrate. The video itself is not changed.', 'Most videos hold AAC sound, which has already lost some detail, and MP3 loses a little more. 192 kbps is enough for music and 96 kbps for speech.', TAGS, 'The whole video is held in memory while it is read, so a film of more than an hour may be too much for a phone.'],
      faq: [['Can it take the sound from a video on a website?', 'No. It works on a video file that is on your device and cannot fetch anything from a link.'], ['Why does my video fail?', 'Either it has no sound track, or your browser cannot play its format. MP4 and WebM work nearly everywhere, and MOV works where the browser knows what is inside.'], LOCAL],
    },
  },
};

export default specs;
