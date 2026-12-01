/**
 * Argon2 for the Argon2 Hash Generator: hash-wasm does the work, this file
 * builds and reads PHC strings (`$argon2id$v=19$m=…,t=…,p=…$salt$hash`) and
 * checks parameters before anything is sent to the worker.
 */
import { argon2d, argon2i, argon2id } from 'hash-wasm';

export type Argon2Variant = 'argon2id' | 'argon2i' | 'argon2d';

export interface Argon2Params {
  variant: Argon2Variant;
  /** KiB. */
  memory: number;
  iterations: number;
  parallelism: number;
  /** Bytes of output. */
  hashLength: number;
}

/** OWASP Password Storage Cheat Sheet, first Argon2id option: 19 MiB, 2 passes, 1 lane. */
export const OWASP_DEFAULTS: Argon2Params = { variant: 'argon2id', memory: 19456, iterations: 2, parallelism: 1, hashLength: 32 };

/** 1 GiB. A browser tab that asks WebAssembly for much more tends to fail outright. */
export const MAX_MEMORY = 1024 * 1024;
export const LIMITS = { iterations: 1000, parallelism: 64, hashLength: 1024, salt: 1024 };

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
/** Standard Base64 without padding, as PHC strings write it. */
export const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/=+$/, '');

export function fromHex(s: string): Uint8Array {
  const t = s.replace(/\s+/g, '');
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(t)) throw new Error('Hex needs an even number of 0-9 and a-f characters.');
  return Uint8Array.from(t.match(/../g) ?? [], (h) => parseInt(h, 16));
}

/** Standard or URL-safe Base64, padding optional. */
export function fromB64(s: string): Uint8Array {
  const t = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(t) || t.length % 4 === 1) throw new Error('Not valid Base64.');
  return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

export type SaltEncoding = 'text' | 'hex' | 'base64';

export function parseSalt(s: string, encoding: SaltEncoding): Uint8Array {
  return encoding === 'text' ? new TextEncoder().encode(s) : encoding === 'hex' ? fromHex(s) : fromB64(s);
}

export type ParamField = 'memory' | 'iterations' | 'parallelism' | 'hashLength' | 'salt';

/** The first parameter that cannot be used and why, or null when all can. */
export function paramsError(p: Argon2Params, saltLength: number): { field: ParamField; message: string } | null {
  const whole = (n: number) => Number.isInteger(n);
  const bad = (field: ParamField, message: string) => ({ field, message });
  if (!whole(p.parallelism) || p.parallelism < 1 || p.parallelism > LIMITS.parallelism) return bad('parallelism', `Parallelism must be a whole number from 1 to ${LIMITS.parallelism}.`);
  if (!whole(p.memory) || p.memory < 8 * p.parallelism) return bad('memory', `Memory must be at least 8 KiB per lane, so ${8 * p.parallelism} KiB for parallelism ${p.parallelism}.`);
  if (p.memory > MAX_MEMORY) return bad('memory', `Memory is capped at ${MAX_MEMORY.toLocaleString('en-GB')} KiB (1 GiB) so the tab does not run out of memory.`);
  if (!whole(p.iterations) || p.iterations < 1 || p.iterations > LIMITS.iterations) return bad('iterations', `Iterations must be a whole number from 1 to ${LIMITS.iterations}.`);
  if (!whole(p.hashLength) || p.hashLength < 4 || p.hashLength > LIMITS.hashLength) return bad('hashLength', `Hash length must be a whole number of bytes from 4 to ${LIMITS.hashLength}.`);
  if (saltLength < 8) return bad('salt', `The salt is ${saltLength} bytes; Argon2 needs at least 8, and 16 is usual.`);
  if (saltLength > LIMITS.salt) return bad('salt', `The salt is ${saltLength} bytes; this page accepts up to ${LIMITS.salt}.`);
  return null;
}

export function toPhc(p: Argon2Params, salt: Uint8Array, hash: Uint8Array): string {
  return `$${p.variant}$v=19$m=${p.memory},t=${p.iterations},p=${p.parallelism}$${toB64(salt)}$${toB64(hash)}`;
}

const PHC = /^\$(argon2id|argon2i|argon2d)\$(?:v=(\d+)\$)?m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

/** Reads a PHC string. Throws with the reason when it is not one this page can check. */
export function parsePhc(s: string): { params: Argon2Params; salt: Uint8Array; hash: Uint8Array } {
  const m = PHC.exec(s.trim());
  if (!m) throw new Error('Not an Argon2 PHC string: expected $argon2id$v=19$m=…,t=…,p=…$salt$hash.');
  if (m[2] !== '19') throw new Error(`Version ${m[2] ?? '16 (no v= field)'} is not supported; only v=19 (Argon2 1.3) is.`);
  const salt = fromB64(m[6]);
  const hash = fromB64(m[7]);
  const params: Argon2Params = { variant: m[1] as Argon2Variant, memory: Number(m[3]), iterations: Number(m[4]), parallelism: Number(m[5]), hashLength: hash.length };
  const error = paramsError(params, salt.length);
  if (error) throw new Error(error.message);
  return { params, salt, hash };
}

const FN = { argon2id, argon2i, argon2d };

export function argon2Raw(p: Argon2Params, password: string, salt: Uint8Array): Promise<Uint8Array> {
  return FN[p.variant]({ password, salt, iterations: p.iterations, parallelism: p.parallelism, memorySize: p.memory, hashLength: p.hashLength, outputType: 'binary' });
}

export async function argon2Hash(p: Argon2Params, password: string, salt: Uint8Array): Promise<{ phc: string; hex: string }> {
  const hash = await argon2Raw(p, password, salt);
  return { phc: toPhc(p, salt, hash), hex: toHex(hash) };
}

export async function argon2Check(phc: string, password: string): Promise<boolean> {
  const { params, salt, hash } = parsePhc(phc);
  const got = await argon2Raw(params, password, salt);
  return got.length === hash.length && got.every((b, i) => b === hash[i]);
}
