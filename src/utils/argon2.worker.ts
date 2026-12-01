/** Argon2 off the main thread: high memory settings take seconds. */
import { argon2Check, argon2Hash, type Argon2Params } from './argon2';

export type Argon2Request = { op: 'hash'; params: Argon2Params; password: string; salt: Uint8Array } | { op: 'verify'; phc: string; password: string };

export interface Argon2Response {
  op: Argon2Request['op'];
  phc?: string;
  hex?: string;
  ok?: boolean;
  ms: number;
  error: string;
}

self.onmessage = async (e: MessageEvent<Argon2Request>) => {
  const started = performance.now();
  const req = e.data;
  let res: Omit<Argon2Response, 'ms' | 'op'>;
  try {
    res = req.op === 'hash' ? { ...(await argon2Hash(req.params, req.password, req.salt)), error: '' } : { ok: await argon2Check(req.phc, req.password), error: '' };
  } catch (err) {
    res = { error: err instanceof Error ? err.message : String(err) };
  }
  self.postMessage({ ...res, op: req.op, ms: Math.round(performance.now() - started) });
};
