/**
 * Timeline vertical: cards alternados ao redor de uma linha central, agrupados
 * por ano → mês → dia. Virtualizada (milhares de memórias) com rolagem da janela.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { EmptyState } from '@/components/ui/feedback';
import { Button, Select } from '@/components/ui/primitives';
import { useBirthDate, useCategoryMap } from '@/hooks/useAppData';
import { useSettings } from '@/stores/settings';
import { useFilters } from '@/stores/filters';
import { safeAgeAt, formatAgeLabel } from '@/lib/age';
import { MONTHS_PT, WEEKDAYS_PT, monthKey, weekday, dayOf, isValidISODate } from '@/lib/dates';
import { sortEvents, primaryCategoryOf } from '@/domain/events';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { MemoryEvent } from '@/domain/schema';

type Row =
  | { kind: 'year'; key: string; year: number | null; count: number }
  | { kind: 'month'; key: string; month: string; count: number; firsts: number }
  | { kind: 'event'; key: string; event: MemoryEvent; side: 0 | 1; dayLabel: string | null };

function monthTitle(key: string) {
  const [y, m] = key.split('-').map(Number);
  const name = MONTHS_PT[m - 1];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${y}`;
}

export function buildRows(events: MemoryEvent[], order: 'asc' | 'desc', collapsed: Set<string>): Row[] {
  const sorted = sortEvents(events, order);
  const dated = sorted.filter((e) => e.date && isValidISODate(e.date));
  const undated = sorted.filter((e) => !e.date || !isValidISODate(e.date));
  const rows: Row[] = [];
  let side: 0 | 1 = 0;

  const byYear = new Map<number, MemoryEvent[]>();
  for (const e of dated) {
    const y = Number(e.date!.slice(0, 4));
    const list = byYear.get(y) ?? [];
    list.push(e);
    byYear.set(y, list);
  }
  for (const [year, list] of byYear) {
    const yKey = `y:${year}`;
    rows.push({ kind: 'year', key: yKey, year, count: list.length });
    if (collapsed.has(yKey)) continue;
    const byMonth = new Map<string, MemoryEvent[]>();
    for (const e of list) {
      const k = monthKey(e.date!);
      const l = byMonth.get(k) ?? [];
      l.push(e);
      byMonth.set(k, l);
    }
    for (const [month, mlist] of byMonth) {
      const mKey = `m:${month}`;
      rows.push({ kind: 'month', key: mKey, month, count: mlist.length, firsts: mlist.filter((e) => e.isFirstTime).length });
      if (collapsed.has(mKey)) continue;
      let lastDay: string | null = null;
      for (const e of mlist) {
        const showDay = e.datePrecision === 'exact' || e.datePrecision === 'approximate' || e.datePrecision === 'range';
        const dayKey = showDay ? e.date! : null;
        const dayLabel = dayKey && dayKey !== lastDay ? `${dayOf(dayKey)} · ${WEEKDAYS_PT[weekday(dayKey)]}` : null;
        lastDay = dayKey;
        rows.push({ kind: 'event', key: e.id, event: e, side, dayLabel });
        side = side === 0 ? 1 : 0;
      }
    }
  }
  if (undated.length) {
    rows.push({ kind: 'year', key: 'y:none', year: null, count: undated.length });
    if (!collapsed.has('y:none'))
      for (const e of undated) {
        rows.push({ kind: 'event', key: e.id, event: e, side, dayLabel: null });
        side = side === 0 ? 1 : 0;
      }
  }
  return rows;
}

export default function VerticalTimeline({ events }: { events: MemoryEvent[] }) {
  const order = useSettings((s) => s.timelineSort);
  const update = useSettings((s) => s.update);
  const birthDate = useBirthDate();
  const cats = useCategoryMap();
  const clearFilters = useFilters((s) => s.clear);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const rows = useMemo(() => buildRows(events, order, collapsed), [events, order, collapsed]);
  const listRef = useRef<HTMLDivElement>(null);
  const [margin, setMargin] = useState(0);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => setMargin(el.getBoundingClientRect().top + window.scrollY);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: (i) => (rows[i].kind === 'year' ? 120 : rows[i].kind === 'month' ? 72 : rows[i].kind === 'event' && rows[i].event.media.length ? 420 : 210),
    overscan: 6,
    scrollMargin: margin,
    getItemKey: (i) => rows[i].key,
  });

  const items = virtualizer.getVirtualItems();
  const firstVisible = items.find((v) => v.end - margin > window.scrollY - margin + 80) ?? items[0];
  let currentLabel = '';
  if (firstVisible) {
    for (let i = firstVisible.index; i >= 0; i--) {
      const r = rows[i];
      if (r.kind === 'month') {
        currentLabel = monthTitle(r.month);
        break;
      }
      if (r.kind === 'year') {
        currentLabel = r.year ? String(r.year) : 'Sem data';
        break;
      }
    }
  }

  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const total = virtualizer.getTotalSize() - window.innerHeight + margin;
      setProgress(total > 0 ? Math.min(1, Math.max(0, (window.scrollY - margin + 200) / total)) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [virtualizer, margin]);

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const allMonthKeys = useMemo(
    () =>
      Array.from(new Set(events.filter((e) => e.date && isValidISODate(e.date)).map((e) => monthKey(e.date!)))).sort(order === 'asc' ? undefined : (a, b) => b.localeCompare(a)),
    [events, order],
  );
  const years = useMemo(() => Array.from(new Set(allMonthKeys.map((k) => k.slice(0, 4)))), [allMonthKeys]);

  const jumpTo = (key: string) => {
    const idx = rows.findIndex((r) => r.key === key);
    if (idx < 0 && key.startsWith('m:')) {
      // mês dentro de um ano recolhido: expande primeiro
      const y = `y:${key.slice(2, 6)}`;
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(y);
        next.delete(key);
        return next;
      });
      window.setTimeout(() => {
        const i = buildRows(events, order, new Set([...collapsed].filter((k) => k !== y && k !== key))).findIndex((r) => r.key === key);
        if (i >= 0) virtualizer.scrollToIndex(i, { align: 'start', behavior: 'auto' });
      }, 30);
      return;
    }
    if (idx >= 0) virtualizer.scrollToIndex(idx, { align: 'start', behavior: 'auto' });
  };

  if (!events.length) {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        <EmptyState
          kind="telescope"
          title="Nenhuma memória com esses filtros"
          description="Ajuste ou limpe os filtros para ver a linha do tempo."
          action={<Button onClick={clearFilters}>Limpar filtros</Button>}
        />
      </div>
    );
  }

  const allKeys = rows.filter((r) => r.kind === 'year').map((r) => r.key);
  const anyCollapsed = collapsed.size > 0;

  return (
    <div className="px-4 sm:px-6 lg:px-10">
      {/* Barra de navegação fixa */}
      <div className="sticky top-16 z-20 -mx-4 mb-4 border-b border-line bg-bg/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10" data-no-print>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <p className="min-w-0 flex-1 truncate font-display text-base text-ink sm:text-lg" aria-live="polite">
            {currentLabel}
          </p>
          <div className="hidden items-center gap-1 md:flex">
            {years.slice(0, 8).map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => jumpTo(`y:${y}`)}
                className="rounded-full px-2.5 py-1 text-xs font-semibold text-ink-soft hover:bg-surface-2 hover:text-ink"
              >
                {y}
              </button>
            ))}
          </div>
          <Select aria-label="Ir para o mês" value="" onChange={(e) => e.target.value && jumpTo(e.target.value)} className="h-9 w-[8.5rem] py-0 text-sm sm:w-auto sm:max-w-[11rem]">
            <option value="">Ir para…</option>
            {allMonthKeys.map((k) => (
              <option key={k} value={`m:${k}`}>
                {monthTitle(k)}
              </option>
            ))}
          </Select>
          <Button
            size="sm"
            variant="ghost"
            aria-label={order === 'desc' ? 'Ordem: mais recentes primeiro' : 'Ordem: mais antigas primeiro'}
            icon={order === 'desc' ? <ArrowDownWideNarrow className="size-4" /> : <ArrowUpNarrowWide className="size-4" />}
            onClick={() => void update({ timelineSort: order === 'desc' ? 'asc' : 'desc' })}
          >
            <span className="hidden sm:inline">{order === 'desc' ? 'Mais recentes' : 'Mais antigas'}</span>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={anyCollapsed ? 'Expandir todos os períodos' : 'Recolher todos os períodos'}
            icon={anyCollapsed ? <ChevronsUpDown className="size-4" /> : <ChevronsDownUp className="size-4" />}
            onClick={() => setCollapsed(anyCollapsed ? new Set() : new Set(allKeys))}
          >
            <span className="hidden sm:inline">{anyCollapsed ? 'Expandir' : 'Recolher'}</span>
          </Button>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-transparent" aria-hidden>
          <div className="h-full origin-left bg-gradient-to-r from-sky via-lilac to-honey transition-transform duration-150" style={{ transform: `scaleX(${progress})` }} />
        </div>
      </div>

      <div ref={listRef} className="relative mx-auto max-w-5xl" style={{ height: virtualizer.getTotalSize() }}>
        <div className="absolute top-0 bottom-0 left-[15px] w-px bg-gradient-to-b from-line-strong via-line-strong to-transparent md:left-1/2" aria-hidden />
        {items.map((v) => {
          const row = rows[v.index];
          return (
            <div
              key={v.key}
              data-index={v.index}
              ref={virtualizer.measureElement}
              className="absolute top-0 left-0 w-full"
              style={{ transform: `translateY(${v.start - margin}px)` }}
            >
              {row.kind === 'year' && (
                <div className="relative flex items-center gap-3 pt-6 pb-4 pl-10 md:justify-center md:pl-0">
                  <button
                    type="button"
                    onClick={() => toggle(row.key)}
                    aria-expanded={!collapsed.has(row.key)}
                    className="group relative z-10 flex items-center gap-3 rounded-full border border-line bg-surface py-2 pr-4 pl-5 shadow-soft"
                  >
                    <span className="font-display text-3xl text-ink">{row.year ?? 'Sem data'}</span>
                    <span className="text-left text-xs leading-tight text-ink-faint">
                      {pluralize(row.count, 'memória', 'memórias')}
                      {row.year && birthDate && (
                        <>
                          <br />
                          {(() => {
                            const a = safeAgeAt(birthDate, `${row.year}-12-31`);
                            const b = safeAgeAt(birthDate, `${row.year}-01-01`);
                            if (!a || a.beforeBirth) return 'antes do nascimento';
                            return b && !b.beforeBirth ? `de ${formatAgeLabel(b)} a ${formatAgeLabel(a)}` : `até ${formatAgeLabel(a)}`;
                          })()}
                        </>
                      )}
                    </span>
                    <ChevronDown className={cn('size-4 text-ink-faint transition', collapsed.has(row.key) && '-rotate-90')} />
                  </button>
                </div>
              )}
              {row.kind === 'month' && (
                <div className="relative flex items-center py-3 pl-10 md:justify-center md:pl-0">
                  <span className="absolute top-1/2 left-[11px] size-[9px] -translate-y-1/2 rounded-full bg-ink md:left-1/2 md:-translate-x-1/2" aria-hidden />
                  <button
                    type="button"
                    onClick={() => toggle(row.key)}
                    aria-expanded={!collapsed.has(row.key)}
                    className="relative z-10 inline-flex items-center gap-2 rounded-full bg-bg px-3 py-1 text-sm md:mx-auto md:bg-surface-2 md:shadow-soft"
                  >
                    <span className="font-semibold text-ink">{monthTitle(row.month)}</span>
                    {birthDate &&
                      (() => {
                        const a = safeAgeAt(birthDate, `${row.month}-15`);
                        return a ? <span className="text-xs text-ink-faint">· {formatAgeLabel(a)}</span> : null;
                      })()}
                    <span className="rounded-full bg-surface px-1.5 text-[11px] font-bold text-ink-soft tabular-nums">{row.count}</span>
                    <ChevronDown className={cn('size-3.5 text-ink-faint transition', collapsed.has(row.key) && '-rotate-90')} />
                  </button>
                </div>
              )}
              {row.kind === 'event' && (
                <div className="relative grid py-3 pl-10 md:grid-cols-2 md:gap-14 md:pl-0">
                  <span
                    className={cn('absolute top-8 left-[9px] z-10 size-[13px] rounded-full ring-4 ring-bg md:left-1/2 md:-translate-x-1/2', row.event.isFirstTime && 'shadow-glow')}
                    style={{ backgroundColor: primaryCategoryOf(row.event, cats).color }}
                    aria-hidden
                  />
                  <div className={cn('min-w-0', row.side === 1 && 'md:col-start-2')}>
                    {row.dayLabel && (
                      <p className={cn('mb-1.5 text-[11px] font-bold tracking-[0.14em] text-ink-faint uppercase', row.side === 0 && 'md:text-right')}>Dia {row.dayLabel}</p>
                    )}
                    <EventCard event={row.event} variant="timeline" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="py-10 text-center text-xs text-ink-faint">{order === 'desc' ? 'Início da história ✦' : 'Até aqui — a história continua ✦'}</p>
    </div>
  );
}
