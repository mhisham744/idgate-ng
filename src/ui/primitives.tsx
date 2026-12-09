import { clsx } from 'clsx'
import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { createContext, useContext, useEffect, useRef, useId } from 'react'
import { X, ChevronDown } from 'lucide-react'
import { createPortal } from 'react-dom'

// A tiny classnames helper so screens don't each re-import clsx.
export function cx(...args: Parameters<typeof clsx>) {
  return clsx(...args)
}

// Stack of currently-open Sheets so Escape only dismisses the topmost one
// (nested sheets must not all close on a single Escape press).
const sheetStack: symbol[] = []
let previousBodyOverflow = ''

// ── Button ──────────────────────────────────────────────────────────────────
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle'
type ButtonSize = 'sm' | 'md' | 'lg'

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  full,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; full?: boolean }) {
  return (
    <button
      className={cx(
        'ui-button inline-flex items-center justify-center gap-2 rounded-2xl font-medium transition-all active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
        'ui-button-' + variant,
        size === 'sm' && 'px-3 py-1.5 text-xs',
        size === 'md' && 'px-4 py-2.5 text-sm',
        size === 'lg' && 'px-5 py-3 text-base',
        variant === 'primary' && 'bg-gradient-to-br from-gate-500 to-gate-700 text-light shadow-sm shadow-gate-600/30 hover:shadow-md hover:shadow-gate-600/40 active:shadow-none',
        variant === 'secondary' && 'bg-gate-50 text-gate-700 hover:bg-gate-100 border border-gate-100',
        variant === 'ghost' && 'text-gate-700 hover:bg-gate-50',
        variant === 'subtle' && 'bg-slate-100 text-slate-700 hover:bg-slate-200',
        variant === 'danger' && 'bg-rose-600 text-light shadow-sm hover:bg-rose-700 active:shadow-none',
        full && 'w-full',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

// ── Card ────────────────────────────────────────────────────────────────────
export function Card({ className, children, onClick, style }: { className?: string; children: ReactNode; onClick?: () => void; style?: CSSProperties }) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onClick()
        }
      } : undefined}
      style={style}
      className={cx(
        'glass-card rounded-3xl',
        onClick && 'cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-card-hover active:scale-[0.99]',
        className,
      )}
    >
      {children}
    </div>
  )
}

// ── Avatar ──────────────────────────────────────────────────────────────────
export function Avatar({
  name,
  color,
  size = 40,
  square,
  icon,
  photo,
}: {
  name: string
  color?: string
  size?: number
  square?: boolean
  icon?: ReactNode
  /** Optional profile photo URL/dataUrl — rendered in place of initials when present. */
  photo?: string
}) {
  const initials = name
    .trim()
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
  return (
    <div
      className={cx('flex items-center justify-center overflow-hidden font-semibold text-light shrink-0', square ? 'rounded-xl' : 'rounded-full')}
      style={{ width: size, height: size, background: color ?? '#64748b', fontSize: size * 0.36 }}
    >
      {photo ? (
        <img src={photo} alt={name} className="h-full w-full object-cover" />
      ) : (
        icon ?? initials ?? '?'
      )}
    </div>
  )
}

// ── Badge / Chip ──────────────────────────────────────────────────────────────
export function Badge({
  children,
  tone = 'slate',
  className,
}: {
  children: ReactNode
  tone?: 'slate' | 'green' | 'amber' | 'red' | 'gate' | 'teal' | 'violet'
  className?: string
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
        tone === 'slate' && 'bg-slate-100 text-slate-600',
        tone === 'green' && 'bg-emerald-100 text-emerald-700',
        tone === 'amber' && 'bg-amber-100 text-amber-700',
        tone === 'red' && 'bg-rose-100 text-rose-700',
        tone === 'gate' && 'bg-gate-100 text-gate-700',
        tone === 'teal' && 'bg-teal-100 text-teal-700',
        tone === 'violet' && 'bg-violet-100 text-violet-700',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Chip({
  active,
  onClick,
  children,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'ui-chip whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
        active ? 'bg-gate-600 text-light shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50',
      )}
    >
      {children}
    </button>
  )
}

// ── Form fields ────────────────────────────────────────────────────────────────
export function Field({ label, hint, children, required }: { label: string; hint?: string; children: ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        {required && <span className="text-rose-500">*</span>}
        {hint && <span className="text-[10px] text-slate-500">· {hint}</span>}
      </div>
      {children}
    </label>
  )
}

const inputCls =
  'ui-input w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-gate-400 focus:bg-white focus:ring-2 focus:ring-gate-100'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />
}
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputCls, 'resize-none', props.className)} />
}
export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cx('relative', className)}>
      <select {...props} className={cx(inputCls, 'w-full appearance-none pe-9')} />
      <ChevronDown
        size={16}
        className="pointer-events-none absolute inset-y-0 end-3 my-auto text-slate-400"
      />
    </div>
  )
}

// ── EmptyState ─────────────────────────────────────────────────────────────────
export function EmptyState({ icon, title, subtitle }: { icon?: ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      {icon && (
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          {icon}
        </div>
      )}
      <p className="text-sm font-medium text-slate-500">{title}</p>
      {subtitle && <p className="max-w-[15rem] text-xs text-slate-500">{subtitle}</p>}
    </div>
  )
}

// ── SectionHeader ─────────────────────────────────────────────────────────────
export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="ui-section-header mb-2 flex items-center justify-between px-1">
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">{title}</h3>
      {action}
    </div>
  )
}

// ── Sheet (bottom sheet modal) ──────────────────────────────────────────────────
const SheetCtx = createContext<{ close: () => void }>({ close: () => {} })
export const useSheet = () => useContext(SheetCtx)

function DialogFrame({
  onClose,
  children,
  title,
  sheet = false,
  className,
}: {
  onClose: () => void;
  children: ReactNode;
  title?: string;
  sheet?: boolean;
  className?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();
  useEffect(() => {
    const id = Symbol("dialog");
    if (sheetStack.length === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    sheetStack.push(id);
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
        ) ?? [],
      ).filter((el) => el.getClientRects().length > 0);
    const frame = requestAnimationFrame(() => {
      // A fast pointer/keyboard interaction may already have entered the dialog.
      // Initial focus must not pull the user out of the field they are editing.
      if (!panel.current?.contains(document.activeElement))
        (focusable()[0] ?? panel.current)?.focus();
    });
    const keydown = (e: KeyboardEvent) => {
      if (sheetStack[sheetStack.length - 1] !== id) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key === "Tab") {
        // Safari may skip buttons in its native Tab order. Move explicitly so
        // keyboard focus stays inside the dialog in every browser setting.
        e.preventDefault();
        const items = focusable().filter((element) => element.tabIndex >= 0);
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey
          ? items[index > 0 ? index - 1 : items.length - 1]
          : items[index >= 0 && index < items.length - 1 ? index + 1 : 0];
        (next ?? panel.current)?.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    const viewport = window.visualViewport;
    const resize = () => {
      const target = overlay.current;
      if (!target) return;
      // Mobile keyboards resize the visual viewport, not always the CSS viewport.
      // Leave browser pinch zoom alone.
      const naturalScale = !viewport || Math.abs(viewport.scale - 1) < 0.01;
      target.style.setProperty('--dialog-height', naturalScale && viewport ? `${viewport.height}px` : '100dvh');
      target.style.setProperty('--dialog-top', naturalScale && viewport ? `${viewport.offsetTop}px` : '0px');
    };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", keydown);
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      const index = sheetStack.indexOf(id);
      if (index >= 0) sheetStack.splice(index, 1);
      if (sheetStack.length === 0) document.body.style.overflow = previousBodyOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return createPortal(
    <div ref={overlay} className={cx("ui-dialog-overlay", sheet && "ui-dialog-sheet")}>
      <div
        className="ui-dialog-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panel}
        tabIndex={-1}
        className={cx("ui-dialog-panel", className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : "Dialog"}
      >
        <div className="ui-dialog-heading">
          {title && <h2 id={titleId}>{title}</h2>}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="icon-button ms-auto"
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  if (!open) return null;
  return (
    <SheetCtx.Provider value={{ close: onClose }}>
      <DialogFrame onClose={onClose} title={title} sheet className={className}>
        <div className="ui-dialog-body thin-scroll">{children}</div>
        {footer && <div className="ui-dialog-footer">{footer}</div>}
      </DialogFrame>
    </SheetCtx.Provider>
  );
}

export function Modal({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <DialogFrame onClose={onClose}>
      <div className="ui-dialog-body thin-scroll">{children}</div>
    </DialogFrame>
  );
}

// ── Toggle ─────────────────────────────────────────────────────────────────────
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  /** Accessible name for the switch (its on-screen label lives in an adjacent element). */
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative h-6 w-10 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
        checked ? 'bg-gate-600' : 'bg-slate-300',
      )}
    >
      <span
        className={cx(
          'absolute top-0.5 start-0.5 h-5 w-5 rounded-full bg-light shadow transition-transform',
          checked ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0',
        )}
      />
    </button>
  )
}

// ── Row (list item) ─────────────────────────────────────────────────────────────
export function Row({
  leading,
  title,
  subtitle,
  trailing,
  onClick,
  className,
}: {
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  trailing?: ReactNode
  onClick?: () => void
  className?: string
}) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onClick()
        }
      } : undefined}
      className={cx(
        'flex items-center gap-3 px-4 py-3',
        onClick && 'cursor-pointer transition-colors hover:bg-slate-50 active:bg-slate-100',
        className,
      )}
    >
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-slate-800">{title}</div>
        {subtitle && <div className="truncate text-xs text-slate-500">{subtitle}</div>}
      </div>
      {trailing}
    </div>
  )
}
