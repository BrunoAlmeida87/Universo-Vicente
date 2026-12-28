import { memo } from 'react';
import { Heart, MapPin, Sparkles, Users, CalendarClock } from 'lucide-react';
import type { Category, MemoryEvent } from '@/domain/schema';
import { coverMedia, eventAgeLabel, formatEventDate, primaryCategoryOf } from '@/domain/events';
import { CategoryIcon } from '@/components/ui/icons';
import { MediaImage } from '@/components/media/Media';
import { cn } from '@/lib/cn';
import { useUI } from '@/stores/ui';
import { useBirthDate, useCategoryMap, usePeopleMap } from '@/hooks/useAppData';

export function CategoryBadge({ category, size = 'md' }: { category: Category; size?: 'sm' | 'md' }) {
  return (
    <span
      className={cn('inline-flex max-w-full items-center gap-1.5 truncate rounded-full font-semibold', size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]')}
      style={{ backgroundColor: `${category.color}55`, color: category.colorDeep }}
    >
      <CategoryIcon name={category.icon} className={size === 'sm' ? 'size-3' : 'size-3.5'} />
      <span className="truncate dark:text-ink">{category.label}</span>
    </span>
  );
}

export function FirstTimeSeal({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full bg-honey px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-navy-900 uppercase shadow-glow', className)}>
      <Sparkles className="size-3" aria-hidden /> Primeira vez
    </span>
  );
}

interface EventCardProps {
  event: MemoryEvent;
  variant?: 'timeline' | 'compact' | 'tile';
  className?: string;
  showAge?: boolean;
  onOpen?: (id: string) => void;
}

/** Card de acontecimento usado nas linhas do tempo, listas e coleções. */
export const EventCard = memo(function EventCard({ event, variant = 'timeline', className, showAge = true, onOpen }: EventCardProps) {
  const birthDate = useBirthDate();
  const cats = useCategoryMap();
  const people = usePeopleMap();
  const openEvent = useUI((s) => s.openEvent);
  const cat = primaryCategoryOf(event, cats);
  const cover = coverMedia(event);
  const age = showAge ? eventAgeLabel(event, birthDate) : null;
  const open = () => (onOpen ? onOpen(event.id) : openEvent(event.id));
  const extraCats = event.categories
    .filter((c) => c !== cat.id)
    .map((c) => cats.get(c))
    .filter(Boolean) as Category[];
  const names = event.people.map((id) => people.get(id)?.name).filter(Boolean) as string[];

  if (variant === 'compact') {
    return (
      <button type="button" onClick={open} className={cn('group flex w-full items-center gap-3 rounded-2xl p-2 text-left transition hover:bg-surface-2', className)}>
        {cover ? (
          <MediaImage media={cover} className="size-12 shrink-0 rounded-xl" showTypeBadge={false} />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${cat.color}55`, color: cat.colorDeep }}>
            <CategoryIcon name={cat.icon} className="size-5" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[14px] font-semibold text-ink group-hover:underline">{event.title}</span>
            {event.isFirstTime && <Sparkles className="size-3.5 shrink-0 text-gold" aria-label="Primeira vez" />}
          </span>
          <span className="block truncate text-xs text-ink-faint">
            {formatEventDate(event, 'short')}
            {age && ` · ${age}`}
          </span>
        </span>
      </button>
    );
  }

  if (variant === 'tile') {
    return (
      <button
        type="button"
        onClick={open}
        className={cn(
          'group relative flex h-full w-full flex-col overflow-hidden rounded-card border border-line bg-surface text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift',
          className,
        )}
      >
        {cover ? (
          <MediaImage media={cover} className="aspect-[4/3] w-full" />
        ) : (
          <div
            className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden"
            style={{ background: `linear-gradient(135deg, ${cat.color}66, ${cat.color}22)` }}
          >
            <CategoryIcon name={cat.icon} className="size-10 opacity-70" style={{ color: cat.colorDeep }} />
          </div>
        )}
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <CategoryBadge category={cat} size="sm" />
            {event.isFirstTime && <FirstTimeSeal />}
          </div>
          <h3 className="font-display text-[17px] leading-snug text-ink">{event.title}</h3>
          <p className="mt-auto text-xs text-ink-faint">
            {formatEventDate(event, 'short')}
            {age && ` · ${age}`}
          </p>
        </div>
      </button>
    );
  }

  return (
    <article
      className={cn(
        'group relative overflow-hidden rounded-card border bg-surface shadow-soft transition duration-300 hover:shadow-lift',
        event.isFirstTime ? 'border-honey/70' : 'border-line',
        className,
      )}
    >
      {event.isFirstTime && <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-honey via-terracotta/70 to-honey" aria-hidden />}
      <button type="button" onClick={open} className="block w-full text-left" aria-label={`Abrir memória: ${event.title}`}>
        {cover && <MediaImage media={cover} className="max-h-72 w-full" />}
        <div className="p-4 sm:p-5">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <CategoryBadge category={cat} size="sm" />
            {event.isFirstTime && <FirstTimeSeal />}
            {event.isFavorite && <Heart className="size-4 fill-rose text-rose-deep" aria-label="Favorito" />}
          </div>
          <h3 className="font-display text-[19px] leading-snug text-ink">{event.title}</h3>
          {event.shortDescription && <p className="mt-1.5 line-clamp-3 text-[14px] leading-relaxed text-ink-soft">{event.shortDescription}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-faint">
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="size-3.5" /> {formatEventDate(event, 'short')}
            </span>
            {age && <span className="rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-ink-soft">{age}</span>}
            {event.location?.name && (
              <span className="inline-flex items-center gap-1" data-sensitive="text">
                <MapPin className="size-3.5" /> {event.location.name}
              </span>
            )}
            {names.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Users className="size-3.5" /> {names.slice(0, 3).join(', ')}
                {names.length > 3 && ` +${names.length - 3}`}
              </span>
            )}
          </div>
          {extraCats.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1">
              {extraCats.map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1 text-[11px] text-ink-faint">
                  <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} /> {c.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </button>
    </article>
  );
});
