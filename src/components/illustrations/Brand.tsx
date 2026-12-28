import { cn } from '@/lib/cn';

/** Marca: um pequeno planeta com anel orbital e uma estrela. */
export function Logo({ className, title = 'Universo Vicente' }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9', className)} role="img" aria-label={title}>
      <defs>
        <linearGradient id="uv-planet" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A8C8E8" />
          <stop offset="1" stopColor="#B8A6D9" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="#243B53" />
      <circle cx="30" cy="34" r="13" fill="url(#uv-planet)" />
      <ellipse cx="30" cy="34" rx="22" ry="6.5" fill="none" stroke="#F2CE78" strokeWidth="2.2" transform="rotate(-18 30 34)" />
      <path d="M30 21 a13 13 0 0 1 13 13" fill="none" stroke="#243B53" strokeWidth="0" />
      <path d="M47 13 l1.6 3.6 3.6 1.6 -3.6 1.6 -1.6 3.6 -1.6 -3.6 -3.6 -1.6 3.6 -1.6z" fill="#F2CE78" />
      <circle cx="15" cy="17" r="1.3" fill="#FAF8F3" />
      <circle cx="52" cy="46" r="1" fill="#FAF8F3" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn('leading-none', className)}>
      <span className="block font-display text-[19px] font-semibold tracking-tight text-ink">Universo Vicente</span>
      <span className="mt-1 block text-[10.5px] font-semibold tracking-[0.14em] text-ink-faint uppercase">primeiras vezes</span>
    </div>
  );
}

/** Pequena estrela de quatro pontas. */
export function Sparkle({ className, size = 14 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden>
      <path d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z" fill="currentColor" />
    </svg>
  );
}

/** Campo de estrelas decorativo e determinístico. */
export function StarField({ count = 40, className, seed = 3 }: { count?: number; className?: string; seed?: number }) {
  let s = seed;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const stars = Array.from({ length: count }, (_, i) => ({ x: rnd() * 100, y: rnd() * 100, r: 0.4 + rnd() * 1.2, d: rnd() * 4, i }));
  return (
    <svg className={cn('pointer-events-none absolute inset-0 h-full w-full', className)} aria-hidden preserveAspectRatio="none">
      {stars.map((st) => (
        <circle
          key={st.i}
          cx={`${st.x}%`}
          cy={`${st.y}%`}
          r={st.r}
          fill="currentColor"
          className="animate-twinkle"
          style={{ animationDelay: `${st.d}s`, transformOrigin: `${st.x}% ${st.y}%` }}
        />
      ))}
    </svg>
  );
}
