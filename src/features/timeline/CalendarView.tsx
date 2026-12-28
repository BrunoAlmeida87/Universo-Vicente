/**
 * Calendário mensal e anual com mapa de calor de registros por dia.
 */
import { useMemo, useState } from 'react';
import { CakeSlice, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, IconButton, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { EventCard } from '@/components/events/EventCard';
import { MediaImage } from '@/components/media/Media';
import { useBirthDate, useCategoryMap, useToday } from '@/hooks/useAppData';
import { useUI } from '@/stores/ui';
import { MONTHS_PT, WEEKDAYS_SHORT_PT, addMonths, daysInMonth, formatLongDate, isValidISODate, monthKey, weekday } from '@/lib/dates';
import { safeAgeAt, formatAgeLabel } from '@/lib/age';
import { coverMedia, primaryCategoryOf } from '@/domain/events';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { MemoryEvent } from '@/domain/schema';

const DAY_PRECISIONS = new Set(['exact', 'approximate', 'range']);
const HEAT = ['transparent', 'rgba(168,200,232,.35)', 'rgba(168,200,232,.6)', 'rgba(184,166,217,.65)', 'rgba(242,206,120,.8)'];
/** Versão suave do mapa de calor para o fundo das células do mês. */
const HEAT_SOFT = ['transparent', 'rgba(168,200,232,.14)', 'rgba(168,200,232,.24)', 'rgba(184,166,217,.26)', 'rgba(242,206,120,.32)'];

function heatLevel(n: number, max: number) {
  if (!n) return 0;
  if (max <= 1) return 2;
  return Math.min(4, 1 + Math.floor(((n - 1) / Math.max(1, max - 1)) * 3.999));
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export default function CalendarView({ events }: { events: MemoryEvent[] }) {
  const today = useToday();
  const birthDate = useBirthDate();
  const cats = useCategoryMap();
  const openEvent = useUI((s) => s.openEvent);

  const byDay = useMemo(() => {
    const m = new Map<string, MemoryEvent[]>();
    for (const e of events) {
      if (!e.date || !isValidISODate(e.date) || !DAY_PRECISIONS.has(e.datePrecision)) continue;
      const l = m.get(e.date) ?? [];
      l.push(e);
      m.set(e.date, l);
    }
    return m;
  }, [events]);
  const byMonthLoose = useMemo(() => {
    const m = new Map<string, MemoryEvent[]>();
    for (const e of events) {
      if (!e.date || !isValidISODate(e.date) || DAY_PRECISIONS.has(e.datePrecision) || e.datePrecision === 'year') continue;
      const k = monthKey(e.date);
      const l = m.get(k) ?? [];
      l.push(e);
      m.set(k, l);
    }
    return m;
  }, [events]);
  const maxPerDay = useMemo(() => Math.max(1, ...Array.from(byDay.values()).map((l) => l.length)), [byDay]);

  const initialMonth = useMemo(() => {
    const dated = events
      .filter((e) => e.date && e.date <= today)
      .map((e) => e.date!)
      .sort();
    return monthKey(dated[dated.length - 1] ?? today);
  }, [events, today]);
  const [view, setView] = useState<'mes' | 'ano'>('mes');
  const [cursor, setCursor] = useState(initialMonth);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [y, m] = cursor.split('-').map(Number);

  const birthMD = birthDate?.slice(5);
  const birthDay = birthDate ? Number(birthDate.slice(8, 10)) : null;

  if (!events.length) {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        <EmptyState kind="moon" title="Calendário vazio" description="Nenhuma memória corresponde aos filtros atuais." />
      </div>
    );
  }

  const header = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <IconButton
        label={view === 'mes' ? 'Mês anterior' : 'Ano anterior'}
        onClick={() => setCursor(view === 'mes' ? monthKey(addMonths(`${cursor}-01`, -1)) : `${y - 1}-${pad(m)}`)}
      >
        <ChevronLeft className="size-5" />
      </IconButton>
      <h2 className="min-w-[11rem] text-center font-display text-2xl text-ink">{view === 'mes' ? `${MONTHS_PT[m - 1].replace(/^./, (c) => c.toUpperCase())} de ${y}` : y}</h2>
      <IconButton label={view === 'mes' ? 'Próximo mês' : 'Próximo ano'} onClick={() => setCursor(view === 'mes' ? monthKey(addMonths(`${cursor}-01`, 1)) : `${y + 1}-${pad(m)}`)}>
        <ChevronRight className="size-5" />
      </IconButton>
      <Button size="sm" variant="ghost" onClick={() => setCursor(monthKey(today))}>
        Hoje
      </Button>
      {birthDate && view === 'mes' && (
        <span className="text-sm text-ink-faint">
          {(() => {
            const a = safeAgeAt(birthDate, `${cursor}-${pad(Math.min(15, daysInMonth(y, m)))}`);
            return a && !a.beforeBirth ? `${formatAgeLabel(a)} neste mês` : '';
          })()}
        </span>
      )}
      <Segmented<'mes' | 'ano'>
        ariaLabel="Visão"
        size="sm"
        className="ml-auto"
        value={view}
        options={[
          { value: 'mes', label: 'Mensal' },
          { value: 'ano', label: 'Anual' },
        ]}
        onChange={setView}
      />
    </div>
  );

  if (view === 'ano') {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        {header}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {MONTHS_PT.map((name, idx) => {
            const mm = idx + 1;
            const dim = daysInMonth(y, mm);
            const first = weekday(`${y}-${pad(mm)}-01`);
            let total = 0;
            const cells = Array.from({ length: dim }, (_, i) => {
              const iso = `${y}-${pad(mm)}-${pad(i + 1)}`;
              const n = byDay.get(iso)?.length ?? 0;
              total += n;
              return { iso, n };
            });
            total += byMonthLoose.get(`${y}-${pad(mm)}`)?.length ?? 0;
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setCursor(`${y}-${pad(mm)}`);
                  setView('mes');
                }}
                className="rounded-[22px] border border-line bg-surface p-4 text-left shadow-soft transition hover:shadow-lift"
              >
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="font-display text-lg text-ink capitalize">{name}</span>
                  <span className="text-xs font-semibold text-ink-faint">{total || ''}</span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: first }, (_, i) => (
                    <span key={`b${i}`} />
                  ))}
                  {cells.map((c) => (
                    <span
                      key={c.iso}
                      title={`${formatLongDate(c.iso)}: ${pluralize(c.n, 'memória', 'memórias')}`}
                      className={cn(
                        'aspect-square rounded-[5px] border',
                        c.iso === today ? 'border-ink' : 'border-line/70',
                        birthMD && c.iso.slice(5) === birthMD && 'ring-2 ring-honey',
                      )}
                      style={{ backgroundColor: HEAT[heatLevel(c.n, maxPerDay)] }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-ink-faint">
          <span>Menos</span>
          {HEAT.map((c, i) => (
            <span key={i} className="size-3.5 rounded-[4px] border border-line" style={{ backgroundColor: c }} />
          ))}
          <span>Mais registros</span>
        </div>
      </div>
    );
  }

  const dim = daysInMonth(y, m);
  const first = weekday(`${cursor}-01`);
  const loose = byMonthLoose.get(cursor) ?? [];
  const selectedEvents = selectedDay ? (byDay.get(selectedDay) ?? []) : [];

  return (
    <div className="px-4 sm:px-6 lg:px-10">
      {header}
      <div className="overflow-hidden rounded-[26px] border border-line bg-surface shadow-soft">
        <div className="grid grid-cols-7 border-b border-line bg-surface-2/60">
          {WEEKDAYS_SHORT_PT.map((d) => (
            <div key={d} className="py-2 text-center text-[11px] font-bold tracking-wider text-ink-faint uppercase">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: first }, (_, i) => (
            <div key={`b${i}`} className="min-h-20 border-r border-b border-line/60 bg-surface-2/30 sm:min-h-28" />
          ))}
          {Array.from({ length: dim }, (_, i) => {
            const day = i + 1;
            const iso = `${cursor}-${pad(day)}`;
            const list = byDay.get(iso) ?? [];
            const isToday = iso === today;
            const isBirthday = birthMD && iso.slice(5) === birthMD && birthDate && iso > birthDate;
            const isMonthly = birthDay === day && birthDate && iso > birthDate && !isBirthday;
            const cover = list.map(coverMedia).find(Boolean);
            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelectedDay(iso === selectedDay ? null : iso)}
                aria-label={`${formatLongDate(iso)}: ${pluralize(list.length, 'memória', 'memórias')}`}
                aria-pressed={iso === selectedDay}
                className={cn(
                  'relative flex min-h-20 flex-col border-r border-b border-line/60 p-1.5 text-left transition hover:bg-surface-2/70 sm:min-h-28 sm:p-2',
                  (first + i + 1) % 7 === 0 && 'border-r-0',
                  iso === selectedDay && 'bg-lilac/15 ring-2 ring-lilac-deep/40 ring-inset',
                )}
                style={{ backgroundColor: list.length && iso !== selectedDay ? HEAT_SOFT[heatLevel(list.length, maxPerDay)] : undefined }}
              >
                <span className="flex items-center gap-1">
                  <span className={cn('flex size-6 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums', isToday ? 'bg-ink text-bg' : 'text-ink-soft')}>
                    {day}
                  </span>
                  {(isBirthday || isMonthly) && (
                    <CakeSlice className={cn('size-3.5', isBirthday ? 'text-terracotta-deep' : 'text-honey-deep')} aria-label={isBirthday ? 'Aniversário' : 'Mêsversário'} />
                  )}
                </span>
                {cover && <MediaImage media={cover} className="mt-1 hidden h-12 w-full rounded-lg sm:block" showTypeBadge={false} />}
                <span className="mt-1 flex flex-col gap-0.5">
                  {list.slice(0, cover ? 1 : 2).map((e) => {
                    const c = primaryCategoryOf(e, cats);
                    return (
                      <span key={e.id} className="flex items-center gap-1 truncate text-[11px] leading-tight text-ink">
                        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: c.colorDeep }} />
                        <span className="hidden truncate sm:inline">{e.title}</span>
                      </span>
                    );
                  })}
                  {list.length > (cover ? 1 : 2) && <span className="text-[10.5px] font-bold text-ink-faint">+{list.length - (cover ? 1 : 2)}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {selectedDay && (
          <div className="rounded-[24px] border border-line bg-surface p-5 shadow-soft">
            <p className="font-display text-xl text-ink">{formatLongDate(selectedDay)}</p>
            {birthDate && (
              <p className="text-xs text-ink-faint">
                {(() => {
                  const a = safeAgeAt(birthDate, selectedDay);
                  return a ? formatAgeLabel(a) : '';
                })()}
              </p>
            )}
            <div className="-mx-2 mt-3 space-y-0.5">
              {selectedEvents.length ? (
                selectedEvents.map((e) => <EventCard key={e.id} event={e} variant="compact" />)
              ) : (
                <p className="px-2 text-sm text-ink-faint">Nenhuma memória registrada neste dia.</p>
              )}
            </div>
          </div>
        )}
        {loose.length > 0 && (
          <div className="rounded-[24px] border border-dashed border-line-strong bg-surface/70 p-5">
            <p className="text-sm font-semibold text-ink">Neste mês, sem dia definido</p>
            <div className="-mx-2 mt-2 space-y-0.5">
              {loose.map((e) => (
                <EventCard key={e.id} event={e} variant="compact" onOpen={openEvent} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
