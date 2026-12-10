import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useDebounce from '../hooks/useDebounce';
import { getErrorMessage } from './errors';

/** One processed image. `name` is the file name it downloads as. */
export interface BatchOutput {
  blob: Blob;
  name: string;
  width: number;
  height: number;
}

interface Entry<S> {
  id: number;
  file: File;
  /** The last outcome, and the settings it was made with; stale once the settings move on. */
  made?: { settings: S; out?: BatchOutput; error?: string };
}

export interface BatchRow {
  id: number;
  file: File;
  /** Present when the file has been processed with the current settings. */
  out?: BatchOutput;
  /** Present when the current settings could not be applied to this file. */
  error?: string;
}

export interface ImageBatch {
  rows: BatchRow[];
  /** Rows finished, well or badly, with the current settings. */
  done: number;
  busy: boolean;
  add: (files: File[]) => void;
  remove: (id: number) => void;
  clear: () => void;
}

/**
 * The file list behind the image tools. With one file the page works on it
 * directly, as it always has. With two or more, each file is run through
 * `process` in turn, and again whenever `settings` changes (debounced).
 *
 * `settings` must keep its identity while nothing changes (`useMemo`), and
 * `process` must be a function declared outside the component.
 */
// ponytail: every result stays in memory until its row is removed, and a settings change decodes each file again; add a size cap or a decode cache if batches grow past a few dozen photos.
export function useImageBatch<S>(settings: S, process: (file: File, settings: S) => Promise<BatchOutput>): ImageBatch {
  const [entries, setEntries] = useState<Entry<S>[]>([]);
  const nextId = useRef(1);
  const tail = useRef<Promise<void>>(Promise.resolve());
  const target = useDebounce(settings, 200);

  const next = entries.length > 1 ? entries.find((e) => e.made?.settings !== target) : undefined;

  useEffect(() => {
    if (!next) return;
    let live = true;
    // Chained: a run that a settings change has made stale still finishes before the next one starts, so only one image is decoded at a time.
    tail.current = tail.current.then(async () => {
      if (!live) return;
      let made: Entry<S>['made'];
      try {
        made = { settings: target, out: await process(next.file, target) };
      } catch (e) {
        made = { settings: target, error: getErrorMessage(e, 'This image could not be processed. Remove it, or try it on its own.') };
      }
      if (live) setEntries((list) => list.map((x) => (x.id === next.id ? { ...x, made } : x)));
    });
    return () => {
      live = false;
    };
  }, [next, target, process]);

  const add = useCallback((files: File[]) => {
    const fresh = files.map((file) => ({ id: nextId.current++, file }));
    setEntries((list) => [...list, ...fresh]);
  }, []);
  const remove = useCallback((id: number) => setEntries((list) => list.filter((e) => e.id !== id)), []);
  const clear = useCallback(() => setEntries([]), []);

  return useMemo(() => {
    // A result counts only while it matches what the controls say now, not what they said 200 ms ago.
    const rows = entries.map(({ id, file, made }) => (made?.settings === settings ? { id, file, out: made.out, error: made.error } : { id, file }));
    const done = rows.filter((r) => r.out || r.error).length;
    return { rows, done, busy: rows.length > 1 && done < rows.length, add, remove, clear };
  }, [entries, settings, add, remove, clear]);
}
