import {
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  type ButtonHTMLAttributes,
  type ReactElement,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Loader2, X, Star } from 'lucide-react';
import { cn } from '@/lib/cn';

/* ------------------------------------------------------------------ */
/* Botões                                                              */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle' | 'gold';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
}

const variantClass: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-110 shadow-soft',
  secondary: 'bg-surface text-ink border border-line hover:border-line-strong hover:bg-surface-2',
  ghost: 'text-ink-soft hover:text-ink hover:bg-surface-2',
  subtle: 'bg-surface-2 text-ink hover:bg-surface-3',
  danger: 'bg-[#9c3d3d] text-white hover:bg-[#873232] shadow-soft',
  gold: 'bg-honey text-navy-900 hover:brightness-105 shadow-soft',
};

const sizeClass: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-full',
  md: 'h-10 px-4 text-sm gap-2 rounded-full',
  lg: 'h-12 px-6 text-[15px] gap-2.5 rounded-full',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, iconRight, loading, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        variantClass[variant],
        sizeClass[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'ghost', size = 'md', active, className, children, type = 'button', ...rest },
  ref,
) {
  const dims = size === 'sm' ? 'size-8' : size === 'lg' ? 'size-12' : 'size-10';
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full transition-all duration-200 active:scale-95 disabled:opacity-40',
        dims,
        variantClass[variant],
        active && 'bg-surface-3 text-ink',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});

/* ------------------------------------------------------------------ */
/* Superfícies                                                         */
/* ------------------------------------------------------------------ */

export function Card({
  className,
  children,
  as: As = 'div',
  ...rest
}: { className?: string; children?: ReactNode; as?: 'div' | 'section' | 'article' | 'li' } & Record<string, unknown>) {
  return (
    <As className={cn('rounded-card border border-line bg-surface shadow-soft', className)} {...rest}>
      {children}
    </As>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  action,
  description,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  action?: ReactNode;
  description?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-4 flex items-end justify-between gap-3', className)}>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-ink-faint uppercase">{eyebrow}</p>}
        <h2 className="font-display text-xl leading-tight text-ink sm:text-2xl">{title}</h2>
        {description && <p className="mt-1 max-w-prose text-sm text-ink-soft">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Badge({ children, className, color, tone = 'soft' }: { children: ReactNode; className?: string; color?: string; tone?: 'soft' | 'solid' | 'outline' }) {
  const style = color
    ? tone === 'solid'
      ? { backgroundColor: color, color: '#17283a' }
      : tone === 'outline'
        ? { borderColor: color }
        : { backgroundColor: `${color}40` }
    : undefined;
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 truncate rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold',
        !color && 'bg-surface-2 text-ink-soft',
        tone === 'outline' && 'border',
        className,
      )}
      style={style}
    >
      {children}
    </span>
  );
}

export function Chip({
  children,
  onRemove,
  active,
  onClick,
  color,
  count,
  className,
}: {
  children: ReactNode;
  onRemove?: () => void;
  active?: boolean;
  onClick?: () => void;
  color?: string;
  count?: number;
  className?: string;
}) {
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag
      {...(onClick ? { type: 'button', onClick, 'aria-pressed': active } : {})}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium transition-colors',
        active ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
        count === 0 && !active && 'opacity-45',
        className,
      )}
    >
      {color && <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />}
      <span className="truncate">{children}</span>
      {count !== undefined && <span className={cn('tabular-nums text-[11px]', active ? 'opacity-80' : 'text-ink-faint')}>{count}</span>}
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="-mr-1 rounded-full p-0.5 hover:bg-surface-3"
          aria-label={`Remover filtro ${typeof children === 'string' ? children : ''}`}
        >
          <X className="size-3" />
        </button>
      )}
    </Tag>
  );
}

/* ------------------------------------------------------------------ */
/* Formulários                                                         */
/* ------------------------------------------------------------------ */

/** Controles que recebem id/aria automaticamente dentro de <Field>. Preenchido abaixo. */
const FORM_CONTROLS = new Set<unknown>();

export function Field({
  label,
  hint,
  error,
  children,
  className,
  htmlFor,
  optional,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
  optional?: boolean;
}) {
  const autoId = useId();
  // Associa automaticamente o rótulo ao controle quando há um único elemento filho.
  const single = isValidElement<{ id?: string }>(children) && (typeof children.type === 'string' || FORM_CONTROLS.has(children.type)) ? children : null;
  const controlId = htmlFor ?? single?.props.id ?? `f${autoId.replace(/:/g, '')}`;
  const msgId = `${controlId}-msg`;
  const content =
    single && !htmlFor
      ? cloneElement(single as ReactElement<Record<string, unknown>>, {
          id: controlId,
          ...(error || hint ? { 'aria-describedby': msgId } : {}),
          ...(error ? { 'aria-invalid': true } : {}),
        })
      : children;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={single || htmlFor ? controlId : undefined} className="flex items-center gap-2 text-[13px] font-semibold text-ink">
        {label}
        {optional && <span className="text-[11px] font-normal text-ink-faint">opcional</span>}
      </label>
      {content}
      {error ? (
        <p id={msgId} className="text-xs font-medium text-[#9c3d3d] dark:text-[#f0a3a3]">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="text-xs text-ink-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const inputBase =
  'w-full rounded-2xl border border-line bg-surface px-3.5 text-[15px] text-ink placeholder:text-ink-faint/80 transition-colors focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/20 disabled:opacity-60';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(inputBase, 'h-11', className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(inputBase, 'min-h-24 py-2.5 leading-relaxed', className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select
      ref={ref}
      className={cn(inputBase, 'h-11 appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2366768a' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
      {...rest}
    >
      {children}
    </select>
  );
});

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-ink-faint">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50', checked ? 'bg-accent' : 'bg-surface-3')}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-200', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  className,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: ReactNode; icon?: ReactNode }>;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-line bg-surface-2 p-1 scrollbar-none', className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-all',
            size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3.5 text-[13px]',
            value === o.value ? 'bg-surface text-ink shadow-soft ring-1 ring-line-strong' : 'text-ink-faint hover:text-ink',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function StarRating({ value, onChange, size = 18, label = 'Importância' }: { value: number | null; onChange?: (v: number) => void; size?: number; label?: string }) {
  const v = value ?? 0;
  return (
    <div className="inline-flex items-center gap-0.5" role={onChange ? 'radiogroup' : 'img'} aria-label={`${label}: ${value ? `${value} de 5` : 'não informada'}`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} estrela${n > 1 ? 's' : ''}`}
            onClick={() => onChange(n)}
            className="rounded p-0.5 transition-transform hover:scale-110"
          >
            <Star style={{ width: size, height: size }} className={n <= v ? 'fill-honey text-gold' : 'text-line-strong'} />
          </button>
        ) : (
          <Star key={n} style={{ width: size, height: size }} className={n <= v ? 'fill-honey text-gold' : 'text-line-strong'} aria-hidden />
        ),
      )}
    </div>
  );
}

export function Spinner({ className, label = 'Carregando' }: { className?: string; label?: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-sm text-ink-faint', className)}>
      <Loader2 className="size-4 animate-spin" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-2xl bg-surface-2', className)} aria-hidden />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-sans text-[11px] text-ink-soft">{children}</kbd>;
}

export function Disclosure({ summary, children, defaultOpen }: { summary: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="group rounded-2xl border border-line bg-surface" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
        {summary}
        <span className="text-ink-faint transition-transform group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <div className="border-t border-line px-4 py-4">{children}</div>
    </details>
  );
}

FORM_CONTROLS.add(Input).add(Textarea).add(Select);
