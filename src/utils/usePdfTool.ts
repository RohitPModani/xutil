import { useEffect, useState } from 'react';
import type { PDFDocument } from 'pdf-lib';
import { getErrorMessage } from './errors';
import { loadPdf } from './pdf';

interface Source {
  bytes: Uint8Array;
  doc: PDFDocument;
}

interface Outcome {
  source: Source;
  key: string;
  blob?: Blob;
  error?: string;
}

/**
 * State for a tool that takes one PDF and writes one back: the chosen file,
 * the opened document (read it, never change it) and the last result.
 * `key` stands for the current options. A result or error made from another
 * file or other options is not offered, so the download always matches the screen.
 */
export function usePdfTool(key: string) {
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [loadError, setLoadError] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reading, setReading] = useState(false);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    // A new file clears the last document and everything made from it.
    setSource(null);
    setOutcome(null);
    setLoadError('');
    if (!file) return;
    let live = true;
    setReading(true);
    file
      .arrayBuffer()
      .then(async (buffer) => {
        const bytes = new Uint8Array(buffer);
        // keepMetadata: the tools show or preserve the file's own properties.
        return { bytes, doc: await loadPdf(bytes, true) };
      })
      .then((s) => live && setSource(s))
      // loadPdf's message is written to follow the file name.
      .catch((e: unknown) => live && setLoadError(`${file.name} ${getErrorMessage(e, 'could not be read.')}`))
      .finally(() => live && setReading(false));
    return () => {
      live = false;
    };
  }, [file]);

  /** Runs `job` on the file's bytes and keeps what it returns as the result for the current options. */
  const run = async (job: (bytes: Uint8Array) => Promise<Uint8Array>) => {
    if (!source) return;
    setWorking(true);
    let made: Outcome;
    try {
      made = { source, key, blob: new Blob([await job(source.bytes)], { type: 'application/pdf' }) };
    } catch (e) {
      made = { source, key, error: `The new PDF could not be written. ${getErrorMessage(e, '')}`.trim() };
    }
    setOutcome(made);
    setWorking(false);
  };

  const current = outcome && outcome.source === source && outcome.key === key ? outcome : null;
  return {
    file,
    setFile,
    doc: source?.doc ?? null,
    pageCount: source?.doc.getPageCount() ?? 0,
    result: current?.blob ?? null,
    error: loadError || current?.error || '',
    busy: reading || working,
    run,
  };
}

export type PdfTool = ReturnType<typeof usePdfTool>;
