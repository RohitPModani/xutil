/**
 * Hex dump rows and file-type detection for the Hex Viewer. Pure, and
 * exercised by scripts/check-inspectors.mjs against `hexdump -C` output.
 */

export interface HexDumpOptions {
  perRow: number;
  offsetBase: 'hex' | 'dec';
  upper: boolean;
  /** Digits in the offset column. Eight unless the file needs more. */
  offsetWidth?: number;
}

/** Offset digits needed for a file of `size` bytes: at least eight, as `hexdump -C` prints. */
export const offsetWidth = (size: number, base: 'hex' | 'dec') => Math.max(8, size.toString(base === 'hex' ? 16 : 10).length);

/**
 * `bytes` as dump lines in the layout of `hexdump -C`: offset, hex bytes in
 * groups of eight, then the printable ASCII between bars with "." for the
 * rest. `start` is the offset of bytes[0] in the file.
 */
export function hexDump(bytes: Uint8Array, start: number, { perRow, offsetBase, upper, offsetWidth: width = 8 }: HexDumpOptions): string {
  const fix = (s: string) => (upper ? s.toUpperCase() : s);
  const lines: string[] = [];
  for (let at = 0; at < bytes.length; at += perRow) {
    let hex = '';
    let ascii = '';
    for (let i = 0; i < perRow; i++) {
      if (i > 0) hex += i % 8 === 0 ? '  ' : ' ';
      if (at + i >= bytes.length) {
        hex += '  ';
        continue;
      }
      const b = bytes[at + i];
      hex += b.toString(16).padStart(2, '0');
      ascii += b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.';
    }
    const offset = (start + at).toString(offsetBase === 'hex' ? 16 : 10).padStart(width, '0');
    lines.push(`${fix(offset)}  ${fix(hex)}  |${ascii}|`);
  }
  return lines.join('\n');
}

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

/** A file type from its first bytes (pass at least 12), or null when no signature matches. */
export function detectType(b: Uint8Array): string | null {
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'PNG image';
  if (starts(b, [0xff, 0xd8, 0xff])) return 'JPEG image';
  if (starts(b, ascii('GIF87a')) || starts(b, ascii('GIF89a'))) return 'GIF image';
  if (starts(b, ascii('RIFF')) && starts(b, ascii('WEBP'), 8)) return 'WebP image';
  if (starts(b, ascii('%PDF-'))) return 'PDF document';
  if (starts(b, [0x50, 0x4b, 0x03, 0x04]) || starts(b, [0x50, 0x4b, 0x05, 0x06]) || starts(b, [0x50, 0x4b, 0x07, 0x08]))
    return 'ZIP archive (also DOCX, XLSX, JAR, APK and other ZIP-based formats)';
  if (starts(b, [0x1f, 0x8b])) return 'GZIP compressed data';
  if (starts(b, [0x7f, 0x45, 0x4c, 0x46])) return 'ELF executable or library';
  if (starts(b, [0xfe, 0xed, 0xfa, 0xce]) || starts(b, [0xce, 0xfa, 0xed, 0xfe])) return 'Mach-O binary (32-bit)';
  if (starts(b, [0xfe, 0xed, 0xfa, 0xcf]) || starts(b, [0xcf, 0xfa, 0xed, 0xfe])) return 'Mach-O binary (64-bit)';
  // CA FE BA BE opens both. The next four bytes are an architecture count (small) or a class file version (45 or more).
  if (starts(b, [0xca, 0xfe, 0xba, 0xbe])) return b[4] === 0 && b[5] === 0 && b[6] === 0 && b[7] < 45 ? 'Mach-O universal binary' : 'Java class file';
  // ponytail: "MZ" alone; following e_lfanew to the "PE\0\0" header would tell a PE from an old DOS program.
  if (starts(b, [0x4d, 0x5a])) return 'PE executable (Windows EXE or DLL, MZ header)';
  return null;
}

/** "4096", "0x1000" or "1000h" → a byte offset. */
export function parseOffset(text: string): number {
  const s = text.trim().replace(/[\s,_]/g, '');
  const m = /^0x([0-9a-f]+)$/i.exec(s) ?? /^([0-9a-f]+)h$/i.exec(s);
  const n = m ? parseInt(m[1], 16) : /^\d+$/.test(s) ? Number(s) : NaN;
  if (!Number.isSafeInteger(n)) throw new Error('Enter an offset as a decimal number such as 4096, or in hex such as 0x1000.');
  return n;
}
