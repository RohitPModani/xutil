import { useId, useRef, useState, type DragEvent } from 'react';
import { FileUp, X } from 'lucide-react';
import { Button, IconButton } from './Button';
import { Callout } from './Panel';
import { cn } from './cn';
import { formatSize } from './format';
import { matchesAccept } from './accept';

export interface FileDropProps {
  accept: string;
  onFile: (file: File) => void;
  /**
   * Accept several files at once. Each accepted file is passed, in order, to this instead of `onFile`.
   * When `file` is also set, an "Add more" button sits beside the chosen file's name.
   */
  onFiles?: (files: File[]) => void;
  onClear?: () => void;
  /** Controlled value. Pass `null` to clear the chip from outside. */
  file?: File | null;
  label?: string;
  /** Replaces the generated list of accepted types in the hint, e.g. "text and code files". */
  hint?: string;
  /** Files above this size are rejected before they can lock up the tab. */
  maxSizeMB?: number;
  disabled?: boolean;
  className?: string;
}

const describeAccept = (accept: string) =>
  accept
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => (r.endsWith('/*') ? `${r.slice(0, -2)} files` : r))
    .join(', ');

/**
 * Click or drop. Shows the chosen file's name and size, and a way to clear it.
 * Dropped files are checked against `accept` the same way picked ones are.
 */
export function FileDrop({ accept, onFile, onFiles, onClear, file: controlled, label = 'Choose a file', hint, maxSizeMB = 5, disabled, className }: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [internal, setInternal] = useState<File | null>(null);
  const file = controlled === undefined ? internal : controlled;
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const id = useId();

  /** Why a file is refused, or '' when it is fine. */
  const reject = (f: File) =>
    !matchesAccept(f, accept)
      ? `${onFiles ? `${f.name} is` : 'That is'} a ${f.type || 'file of unknown type'}. Choose ${describeAccept(accept)}.`
      : f.size > maxSizeMB * 1024 * 1024
        ? `${onFiles ? f.name : 'That file'} is ${formatSize(f.size)}. The limit is ${maxSizeMB} MB.`
        : '';

  const take = (list: FileList | null | undefined) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    if (inputRef.current) inputRef.current.value = '';
    if (onFiles) {
      const problems = files.map(reject).filter(Boolean);
      setError(problems.join(' '));
      const ok = files.filter((f) => !reject(f));
      if (ok.length) onFiles(ok);
      return;
    }
    const f = files[0];
    const problem = reject(f);
    if (problem) return setError(problem);
    setError(files.length > 1 ? `Only the first of ${files.length} files is used.` : '');
    setInternal(f);
    onFile(f);
  };

  const clear = () => {
    setInternal(null);
    setError('');
    if (inputRef.current) inputRef.current.value = '';
    onClear?.();
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (disabled) return;
    take(e.dataTransfer.files);
  };

  return (
    <div className={className}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          'flex min-h-12 flex-wrap items-center gap-3 rounded-md border border-dashed px-3 py-2 transition-colors duration-150',
          over ? 'border-primary bg-surface' : 'border-control/70',
          disabled && 'opacity-60'
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          multiple={Boolean(onFiles)}
          aria-label={label}
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            // take() resets the input so picking the same file again still fires onChange.
            take(e.target.files);
          }}
        />
        {file ? (
          <>
            <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink" title={file.name}>
              {file.name}
              <span className="ml-2 text-muted">{formatSize(file.size)}</span>
            </span>
            {/* Only a caller that takes several files and still shows one as chosen gets this; no other caller is affected. */}
            {onFiles && (
              <Button size="sm" disabled={disabled} onClick={() => inputRef.current?.click()} icon={<FileUp className="h-3.5 w-3.5" aria-hidden="true" />}>
                Add more
              </Button>
            )}
            <IconButton label="Remove file" size="sm" onClick={clear} disabled={disabled}>
              <X className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </>
        ) : (
          <>
            <Button
              size="sm"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              icon={<FileUp className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {label}
            </Button>
            <span className="text-xs text-muted">
              or drop {onFiles ? 'them' : 'it'} here · {hint ? `${hint} · ` : accept ? `${accept.replace(/\./g, '').replace(/,/g, ', ')} · ` : ''}up to {maxSizeMB} MB
            </span>
          </>
        )}
      </div>
      {error && (
        <Callout tone="error" className="mt-2">
          {error}
        </Callout>
      )}
    </div>
  );
}
