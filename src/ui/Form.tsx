import {
  Children,
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  useLayoutEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { CornerDownLeft, Lightbulb } from 'lucide-react';
import { cn } from './cn';

/* ---- Field: label + control + hint/error ------------------------------- */

export interface FieldProps {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  /** Small controls on the label row's right side (Copy, Clear, counts). */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** The place an error names ("Line 3, column 5: …"), or null when it names none. */
function errorPlace(error: ReactNode) {
  const m = typeof error === 'string' ? /\bline (\d+)(?:(?:,| and)? column (\d+))?/i.exec(error) : null;
  return m ? { line: Number(m[1]), column: Number(m[2] ?? 1) } : null;
}

/** Puts the caret on a 1-based line and column of a textarea and brings it into view. */
function goTo(el: HTMLTextAreaElement, { line, column }: { line: number; column: number }) {
  const lines = el.value.split('\n');
  const row = Math.min(line, lines.length) - 1;
  const start = lines.slice(0, row).reduce((n, l) => n + l.length + 1, 0) + Math.min(column - 1, lines[row].length);
  el.focus();
  el.setSelectionRange(start, Math.min(start + 1, el.value.length));
  // Soft-wrapped lines above make this approximate; the selection is what marks the spot.
  el.scrollTop = Math.max(0, (row / lines.length) * el.scrollHeight - el.clientHeight / 2);
}

/**
 * The first element child is the control: it receives `aria-describedby`
 * pointing at the hint or error, and `aria-invalid` while there is an error,
 * so assistive tech reads the reason, not just "invalid".
 */
export function Field({ label, htmlFor, hint, error, actions, className, children }: FieldProps) {
  const descId = useId();
  const hasDesc = Boolean(error || hint);
  const place = htmlFor ? errorPlace(error) : null;
  let linked = false;
  let isText = false;
  const kids = Children.map(children, (child) => {
    if (linked || !isValidElement(child)) return child;
    linked = true;
    isText = child.type === TextArea;
    const el = child as ReactElement<Record<string, unknown>>;
    const existing = el.props['aria-describedby'] as string | undefined;
    return cloneElement(el, {
      'aria-describedby': [existing, hasDesc ? descId : undefined].filter(Boolean).join(' ') || undefined,
      'aria-invalid': error ? true : el.props['aria-invalid'],
    });
  });

  return (
    <div className={cn('min-w-0', className)}>
      <div className={cn('field-row mb-1.5 flex items-center justify-between gap-3', Boolean(actions) && 'min-h-8')}>
        <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
          {label}
        </label>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {kids}
      {error ? (
        <p id={descId} className="mt-1.5 text-[13px] leading-snug text-danger" role="alert">
          {error}
          {place && isText && (
            <button
              type="button"
              className="ml-2 inline-flex items-center gap-1 font-medium text-link hover:underline"
              onClick={() => {
                const el = document.getElementById(htmlFor ?? '');
                if (el instanceof HTMLTextAreaElement) goTo(el, place);
              }}
            >
              <CornerDownLeft className="h-3 w-3" aria-hidden="true" />
              Go to error
            </button>
          )}
        </p>
      ) : hint ? (
        <p id={descId} className="mt-1.5 text-[13px] leading-snug text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/* ---- Input ------------------------------------------------------------- */

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { mono = true, className, ...rest },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn('control h-10', mono ? 'font-mono text-sm' : 'text-sm', className)}
      {...rest}
    />
  );
});

/* ---- Select ------------------------------------------------------------ */

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) {
    return (
      <select ref={ref} className={cn('control h-10 text-sm', className)} {...rest}>
        {children}
      </select>
    );
  }
);

/* ---- TextArea ---------------------------------------------------------- */

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  value: string;
  /** Grow with content (capped). Default on. */
  autoSize?: boolean;
  mono?: boolean;
  /** Show "n chars · n lines" under the field. */
  stats?: boolean;
  /** Offer to fill the empty field with this example; `true` uses the placeholder. */
  sample?: string | boolean;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { value, autoSize = true, mono = true, stats, sample, rows = 6, className, ...rest },
  ref
) {
  const innerRef = useRef<HTMLTextAreaElement>(null);
  const setRefs = (el: HTMLTextAreaElement | null) => {
    innerRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  };

  // While empty the height follows `rows`; an empty textarea measures its
  // placeholder laid out one character per line, which is nonsense.
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el || !autoSize) return;
    if (!value) {
      el.style.height = '';
      return;
    }
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value, autoSize]);

  const lines = value ? value.split('\n').length : 0;
  const example = sample === true ? rest.placeholder : sample || '';

  // Through the DOM, so the page's own onChange runs as if the text had been typed.
  const fill = () => {
    const el = innerRef.current;
    if (!el || !example) return;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(el, example);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.focus();
  };

  return (
    <>
      <textarea
        ref={setRefs}
        value={value}
        rows={rows}
        spellCheck={false}
        className={cn(
          'control thin-scroll resize-y py-2 leading-relaxed',
          autoSize && 'max-h-[32rem] resize-none',
          mono ? 'font-mono text-sm' : 'text-sm',
          className
        )}
        {...rest}
      />
      {(stats || (example && !value)) && (
        <div className="mt-1 flex min-h-5 items-center justify-between gap-3">
          {example && !value ? (
            <button type="button" onClick={fill} className="inline-flex items-center gap-1 text-sm font-medium text-link hover:underline">
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              Try an example
            </button>
          ) : (
            <span />
          )}
          {stats && (
            <p className="font-mono text-[11px] tabular-nums text-muted" aria-live="off">
              {value.length.toLocaleString()} chars · {lines.toLocaleString()} {lines === 1 ? 'line' : 'lines'}
            </p>
          )}
        </div>
      )}
    </>
  );
});

/* ---- Checkbox ---------------------------------------------------------- */

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
}

export function Checkbox({ label, className, id, ...rest }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <label htmlFor={inputId} className={cn('inline-flex cursor-pointer items-center gap-2 text-sm text-ink', className)}>
      <input id={inputId} type="checkbox" className="h-4 w-4 rounded border-control" {...rest} />
      {label}
    </label>
  );
}

/* ---- Segmented control ------------------------------------------------- */

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

export interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group. */
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}

/** A radio group drawn as connected buttons. Arrow keys move the selection. */
export function Segmented<T extends string>({ options, value, onChange, label, size = 'md', className }: SegmentedProps<T>) {
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = options.findIndex((o) => o.value === value);
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % options.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + options.length) % options.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = options.length - 1;
    if (next === -1) return;
    e.preventDefault();
    onChange(options[next].value);
    // Keep focus with the selection, otherwise it sits on a tabIndex=-1 button.
    (e.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('thin-scroll inline-flex max-w-full overflow-x-auto rounded-md border border-line bg-surface p-0.5', className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded px-3 font-medium transition-colors duration-150 ease-out',
              size === 'sm' ? 'h-6 text-xs' : 'h-8 text-sm',
              active ? 'bg-panel text-ink shadow-sm' : 'text-muted hover:text-ink'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
