import { findReplace, type FindRequest } from '../../utils/findReplace';

/** Find and replace off the main thread; the page kills this worker when a pattern runs too long. */
self.onmessage = (e: MessageEvent<FindRequest>) => self.postMessage(findReplace(e.data));
