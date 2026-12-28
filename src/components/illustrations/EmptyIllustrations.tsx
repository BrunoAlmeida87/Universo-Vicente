import { cn } from '@/lib/cn';

export type EmptyKind = 'telescope' | 'moon' | 'planet' | 'book' | 'letter' | 'map' | 'words' | 'growth';

/** Ilustrações delicadas em traço para estados vazios. */
export function EmptyIllustration({ kind = 'planet', className }: { kind?: EmptyKind; className?: string }) {
  const stroke = 'currentColor';
  return (
    <svg
      viewBox="0 0 160 120"
      className={cn('h-28 w-auto text-ink-faint', className)}
      fill="none"
      stroke={stroke}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <g opacity="0.5">
        <path d="M20 18 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5z" fill="#F2CE78" stroke="none" />
        <circle cx="140" cy="22" r="1.6" fill="currentColor" stroke="none" />
        <circle cx="128" cy="96" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="34" cy="92" r="1.2" fill="currentColor" stroke="none" />
      </g>
      {kind === 'telescope' && (
        <>
          <path d="M48 70 L104 38 L110 48 L54 80 Z" fill="#A8C8E8" fillOpacity="0.35" />
          <path d="M104 38 L116 31 L122 41 L110 48" />
          <path d="M72 66 L60 104 M78 62 L92 104 M66 104 h32" />
          <path d="M128 18 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="#F2CE78" stroke="none" />
        </>
      )}
      {kind === 'moon' && (
        <>
          <path d="M96 24 a34 34 0 1 0 22 56 a28 28 0 1 1 -22 -56z" fill="#F2CE78" fillOpacity="0.35" />
          <path d="M40 98 q20 -10 40 0 t40 0" />
        </>
      )}
      {kind === 'planet' && (
        <>
          <circle cx="80" cy="60" r="24" fill="#B8A6D9" fillOpacity="0.3" />
          <ellipse cx="80" cy="60" rx="46" ry="12" transform="rotate(-15 80 60)" stroke="#DF9678" />
          <circle cx="122" cy="40" r="5" fill="#A8C5AD" fillOpacity="0.6" />
        </>
      )}
      {kind === 'book' && (
        <>
          <path d="M80 34 Q60 26 36 30 V92 Q60 88 80 96 Q100 88 124 92 V30 Q100 26 80 34 Z" fill="#E5B5B5" fillOpacity="0.25" />
          <path d="M80 34 V96" />
          <path d="M46 44 h22 M46 54 h22 M92 44 h22 M92 54 h16" opacity="0.6" />
        </>
      )}
      {kind === 'letter' && (
        <>
          <rect x="38" y="36" width="84" height="56" rx="6" fill="#F2CE78" fillOpacity="0.25" />
          <path d="M38 40 L80 70 L122 40" />
          <circle cx="80" cy="74" r="7" fill="#DF9678" stroke="none" />
        </>
      )}
      {kind === 'map' && (
        <>
          <path d="M30 40 L62 30 L98 40 L130 30 V88 L98 98 L62 88 L30 98 Z" fill="#A8C5AD" fillOpacity="0.25" />
          <path d="M62 30 V88 M98 40 V98" opacity="0.6" />
          <path d="M80 50 c-8 0 -12 6 -12 11 c0 8 12 19 12 19 s12 -11 12 -19 c0 -5 -4 -11 -12 -11z" fill="#DF9678" fillOpacity="0.6" />
        </>
      )}
      {kind === 'words' && (
        <>
          <path d="M34 36 h60 a10 10 0 0 1 10 10 v20 a10 10 0 0 1 -10 10 h-38 l-14 12 v-12 h-8 a10 10 0 0 1 -10 -10 v-20 a10 10 0 0 1 10 -10z" fill="#DF9678" fillOpacity="0.2" />
          <path d="M112 54 h14 a8 8 0 0 1 8 8 v14 a8 8 0 0 1 -8 8 h-4 v10 l-10 -10 h-10" />
        </>
      )}
      {kind === 'growth' && (
        <>
          <path d="M40 100 V30 M40 100 H130" />
          <path d="M46 92 C70 84 86 62 124 40" stroke="#A8C5AD" strokeWidth="2.4" />
          <circle cx="124" cy="40" r="4" fill="#A8C5AD" stroke="none" />
        </>
      )}
    </svg>
  );
}
