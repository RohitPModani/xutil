import { useEffect, useRef, useState } from 'react';
import { Ask } from './Ask';

interface CommandPaletteProps {
  open: boolean;
  /** What the box opens with: the footer's Help asks "help". */
  initial?: string;
  onClose: () => void;
  onRequest: () => void;
}

/** The search box from anywhere: ⌘K, or / outside a field. */
export function CommandPalette({ open, initial = '', onClose, onRequest }: CommandPaletteProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      setQuery(initial);
      el.showModal();
    } else if (!open && el.open) el.close();
  }, [open, initial]);

  return (
    <dialog
      ref={ref}
      aria-label="Search"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="mx-auto mb-auto mt-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-line bg-panel p-0 text-ink shadow-xl sm:mt-[10dvh] sm:h-fit sm:max-w-2xl sm:rounded-lg sm:border"
    >
      {open && (
        <div className="flex h-full flex-col sm:h-auto sm:max-h-[76dvh]">
          <Ask
            dialog
            query={query}
            onQuery={setQuery}
            onGo={onClose}
            onRequest={() => {
              onClose();
              onRequest();
            }}
          />
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line px-3 py-2 text-xs text-muted">
            <span className="hidden sm:inline" aria-hidden="true">
              <kbd>↑</kbd> <kbd>↓</kbd> move <kbd className="ml-2">↵</kbd> open
            </span>
            <span className="sm:hidden">Worked out on your device</span>
            <button type="button" onClick={onClose} className="rounded px-2 py-1 font-medium hover:bg-surface hover:text-ink">
              Close
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
