/**
 * Timeline horizontal: arrastar, roda/pinça para aproximar, níveis de zoom,
 * minimapa, agrupamento de eventos próximos e prevenção de sobreposição.
 */
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { CalendarCheck2, Maximize2, Minus, Plus, Sparkles } from 'lucide-react';
import { Button, IconButton, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { MediaImage } from '@/components/media/Media';
import { CategoryIcon } from '@/components/ui/icons';
import { useBirthDate, useCategoryMap, useReducedMotion, useToday } from '@/hooks/useAppData';
import { useUI } from '@/stores/ui';
import { DAY_IN_MS, isoToTime, isValidISODate, formatShortDate, timeToISO } from '@/lib/dates';
import { coverMedia, eventAgeLabel, formatEventDate, primaryCategoryOf, sortEvents } from '@/domain/events';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { MemoryEvent } from '@/domain/schema';
import { ZOOM_PRESETS, assignLanes, clusterOverflow, dateTicks, ageTicks, nearestPreset, type ZoomPreset } from './timeScale';
import { useElementWidth, useTimeZoom } from './useTimeZoom';

const HEIGHT = 470;
const AXIS_Y = HEIGHT - 64;

export function timelineDomain(events: MemoryEvent[], birthDate: string | null, today: string): [number, number] {
  const times = events.filter((e) => e.date && isValidISODate(e.date)).map((e) => isoToTime(e.date!));
  const start = Math.min(...times, birthDate ? isoToTime(birthDate) : Infinity, isoToTime(today));
  const end = Math.max(...times, isoToTime(today));
  const pad = Math.max(20 * DAY_IN_MS, (end - start) * 0.03);
  return [start - pad, end + pad];
}

export default function HorizontalTimeline({ events }: { events: MemoryEvent[] }) {
  const birthDate = useBirthDate();
  const today = useToday();
  const cats = useCategoryMap();
  const reduced = useReducedMotion();
  const openEvent = useUI((s) => s.openEvent);
  const areaRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(areaRef);
  const [axis, setAxis] = useState<'data' | 'idade'>('data');
  const [hover, setHover] = useState<string | null>(null);

  const dated = useMemo(
    () =>
      sortEvents(
        events.filter((e) => e.date && isValidISODate(e.date)),
        'asc',
      ),
    [events],
  );
  const undatedCount = events.length - dated.length;
  const domain = useMemo(() => timelineDomain(dated, birthDate, today), [dated, birthDate, today]);
  const { scale, base, zoomToRange, centerOn, zoomBy, panBy, visible, spanDays } = useTimeZoom(areaRef, { domain, width, reducedMotion: reduced, minDays: 5 });

  const pxPerDay = width / Math.max(1, spanDays);
  const mode: 'card' | 'pill' | 'dot' = pxPerDay >= 5 ? 'card' : pxPerDay >= 0.9 ? 'pill' : 'dot';
  const itemW = mode === 'card' ? 196 : mode === 'pill' ? 132 : 14;
  const laneH = mode === 'card' ? 118 : mode === 'pill' ? 34 : 17;
  const maxLanes = Math.min(mode === 'pill' ? 8 : 20, Math.max(1, Math.floor((AXIS_Y - 70) / laneH)));

  const layout = useMemo(() => {
    const margin = itemW;
    const inView = dated.filter((e) => {
      const x = scale(isoToTime(e.date!));
      return x > -margin && x < width + margin;
    });
    const items = inView.map((e) => ({ e, x: scale(isoToTime(e.date!)), time: isoToTime(e.date!) }));
    // Prioriza conquistas e memórias mais importantes nas faixas visíveis.
    const lanes = assignLanes(
      items.map((i) => ({ x: i.x, width: itemW })),
      maxLanes,
    );
    const placed = items.map((it, i) => ({ ...it, lane: lanes[i] })).filter((p) => p.lane >= 0);
    const overflow = items.filter((_, i) => lanes[i] < 0).map((it) => ({ x: it.x, time: it.time, item: it.e }));
    const clusters = clusterOverflow(overflow, 34);
    return { placed, clusters, inViewCount: inView.length };
  }, [dated, scale, width, itemW, maxLanes]);

  const ticks = useMemo(() => {
    const max = Math.max(3, Math.floor(width / 90));
    return axis === 'idade' && birthDate ? ageTicks(visible[0], visible[1], birthDate, max) : dateTicks(visible[0], visible[1], max);
  }, [visible, width, axis, birthDate]);

  // Densidade para o minimapa (por semana)
  const density = useMemo(() => {
    const bins = Math.max(20, Math.floor(width / 6));
    const counts = new Array(bins).fill(0) as number[];
    const [d0, d1] = domain;
    for (const e of dated) {
      const i = Math.min(bins - 1, Math.floor(((isoToTime(e.date!) - d0) / (d1 - d0)) * bins));
      counts[i]++;
    }
    return { counts, max: Math.max(1, ...counts) };
  }, [dated, domain, width]);

  const preset = nearestPreset(spanDays);
  const todayX = scale(isoToTime(today));
  const birthX = birthDate ? scale(isoToTime(birthDate)) : null;

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') panBy(width * 0.25);
    else if (e.key === 'ArrowRight') panBy(-width * 0.25);
    else if (e.key === '+' || e.key === '=') zoomBy(1.6);
    else if (e.key === '-') zoomBy(1 / 1.6);
    else return;
    e.preventDefault();
  };

  const miniRef = useRef<HTMLDivElement>(null);
  const moveMini = (e: RPointerEvent<HTMLDivElement>) => {
    const rect = miniRef.current!.getBoundingClientRect();
    const t = base.invert(e.clientX - rect.left).getTime();
    const span = visible[1] - visible[0];
    zoomToRange(t - span / 2, t + span / 2, false);
  };

  if (!dated.length) {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        <EmptyState
          kind="telescope"
          title="Nada para mostrar no eixo do tempo"
          description={
            undatedCount
              ? `${pluralize(undatedCount, 'memória está', 'memórias estão')} sem data confirmada e aparecem na timeline vertical.`
              : 'Registre memórias com data para vê-las aqui.'
          }
        />
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-10">
      <div className="mb-3 flex flex-wrap items-center gap-2" data-no-print>
        <Segmented<ZoomPreset>
          ariaLabel="Nível de zoom"
          size="sm"
          value={preset}
          options={(Object.keys(ZOOM_PRESETS) as ZoomPreset[]).map((k) => ({ value: k, label: ZOOM_PRESETS[k].label }))}
          onChange={(p) => centerOn((visible[0] + visible[1]) / 2, ZOOM_PRESETS[p].days)}
        />
        <div className="flex items-center gap-1">
          <IconButton label="Afastar" onClick={() => zoomBy(1 / 1.6)}>
            <Minus className="size-4" />
          </IconButton>
          <IconButton label="Aproximar" onClick={() => zoomBy(1.6)}>
            <Plus className="size-4" />
          </IconButton>
        </div>
        <Button size="sm" icon={<CalendarCheck2 className="size-4" />} onClick={() => centerOn(isoToTime(today), Math.min(spanDays, 120))}>
          Hoje
        </Button>
        <Button size="sm" icon={<Maximize2 className="size-4" />} onClick={() => zoomToRange(domain[0], domain[1])}>
          Toda a vida
        </Button>
        {birthDate && (
          <Segmented<'data' | 'idade'>
            ariaLabel="Eixo"
            size="sm"
            value={axis}
            options={[
              { value: 'data', label: 'Datas' },
              { value: 'idade', label: 'Idade' },
            ]}
            onChange={setAxis}
            className="ml-auto"
          />
        )}
      </div>

      <div className="relative overflow-hidden rounded-[28px] border border-line bg-surface shadow-soft">
        <div
          ref={areaRef}
          role="application"
          aria-label="Linha do tempo horizontal. Use as setas para deslocar e + ou − para aproximar."
          tabIndex={0}
          onKeyDown={onKey}
          className="relative cursor-grab touch-none select-none outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-focus/50"
          style={{ height: HEIGHT }}
        >
          {/* faixas de fundo por ano */}
          {ticks
            .filter((t) => t.major)
            .map((t) => (
              <div key={`g${t.time}`} className="pointer-events-none absolute top-0 w-px bg-line" style={{ left: scale(t.time), height: AXIS_Y }} />
            ))}
          {birthX !== null && birthX > -20 && birthX < width + 20 && (
            <div className="pointer-events-none absolute top-0" style={{ left: birthX, height: AXIS_Y }}>
              <div className="h-full w-px bg-honey" />
              <span className="absolute top-3 left-1.5 rounded-full bg-honey px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-navy-900">Nascimento</span>
            </div>
          )}
          {todayX > -20 && todayX < width + 20 && (
            <div className="pointer-events-none absolute top-0" style={{ left: todayX, height: AXIS_Y }}>
              <div className="h-full w-px border-l border-dashed border-sky-deep" />
              <span className="absolute top-3 right-1.5 rounded-full bg-sky px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-navy-900">Hoje</span>
            </div>
          )}

          {/* eixo */}
          <div className="pointer-events-none absolute inset-x-0 h-px bg-line-strong" style={{ top: AXIS_Y }} />
          {ticks.map((t) => (
            <div key={t.time} className="pointer-events-none absolute" style={{ left: scale(t.time), top: AXIS_Y }}>
              <div className={cn('w-px bg-line-strong', t.major ? 'h-3' : 'h-2')} />
              <span className={cn('absolute top-4 -translate-x-1/2 whitespace-nowrap', t.major ? 'text-[12px] font-bold text-ink' : 'text-[11px] text-ink-faint')}>{t.label}</span>
            </div>
          ))}

          {/* itens */}
          {layout.placed.map(({ e, x, lane }) => {
            const cat = primaryCategoryOf(e, cats);
            const y = AXIS_Y - 22 - lane * laneH;
            const cover = coverMedia(e);
            const isHover = hover === e.id;
            return (
              <div key={e.id} className="absolute" style={{ left: x, top: 0, height: AXIS_Y }}>
                <div className="pointer-events-none absolute w-px" style={{ top: y, height: AXIS_Y - y, background: `${cat.color}` }} />
                <span
                  className={cn(
                    'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface',
                    e.isFirstTime ? 'size-3 shadow-glow' : 'size-2.5',
                  )}
                  style={{ top: AXIS_Y, backgroundColor: cat.colorDeep }}
                />
                {mode === 'dot' ? (
                  <button
                    type="button"
                    onClick={() => openEvent(e.id)}
                    onPointerEnter={() => setHover(e.id)}
                    onPointerLeave={() => setHover(null)}
                    aria-label={`${e.title}, ${formatEventDate(e, 'short')}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface transition hover:scale-150"
                    style={{ top: y, width: 12, height: 12, backgroundColor: cat.color }}
                  />
                ) : mode === 'pill' ? (
                  <button
                    type="button"
                    onClick={() => openEvent(e.id)}
                    onPointerEnter={() => setHover(e.id)}
                    onPointerLeave={() => setHover(null)}
                    className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-line bg-surface py-0.5 pr-2.5 pl-0.5 text-left shadow-soft transition hover:z-10 hover:shadow-lift"
                    style={{ top: y, width: itemW - 6 }}
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${cat.color}88` }}>
                      {e.isFirstTime ? <Sparkles className="size-3 text-navy-900" /> : <CategoryIcon name={cat.icon} className="size-3 text-navy-900" />}
                    </span>
                    <span className="truncate text-[12px] font-semibold text-ink">{e.title}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openEvent(e.id)}
                    onPointerEnter={() => setHover(e.id)}
                    onPointerLeave={() => setHover(null)}
                    className={cn(
                      'absolute flex -translate-x-1/2 -translate-y-full gap-2 overflow-hidden rounded-2xl border bg-surface p-2 text-left shadow-soft transition hover:z-10 hover:shadow-lift',
                      e.isFirstTime ? 'border-honey' : 'border-line',
                    )}
                    style={{ top: y + 8, width: itemW - 8, height: laneH - 14 }}
                  >
                    {cover ? (
                      <MediaImage media={cover} className="h-full w-16 shrink-0 rounded-xl" showTypeBadge={false} />
                    ) : (
                      <span className="flex h-full w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${cat.color}55` }}>
                        <CategoryIcon name={cat.icon} className="size-4" style={{ color: cat.colorDeep }} />
                      </span>
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="line-clamp-2 text-[13px] leading-snug font-semibold text-ink">{e.title}</span>
                      <span className="mt-auto truncate text-[11px] text-ink-faint">{formatShortDate(e.date!)}</span>
                      {birthDate && <span className="truncate text-[11px] text-ink-faint">{eventAgeLabel(e, birthDate)}</span>}
                    </span>
                  </button>
                )}
                {isHover && mode !== 'card' && (
                  <div
                    className="pointer-events-none absolute z-20 w-56 -translate-x-1/2 rounded-2xl border border-line bg-surface p-3 shadow-lift"
                    style={{ top: Math.max(8, y - 96) }}
                  >
                    <p className="text-[13px] font-semibold text-ink">{e.title}</p>
                    <p className="mt-0.5 text-[11px] text-ink-faint">
                      {formatEventDate(e, 'short')}
                      {birthDate && ` · ${eventAgeLabel(e, birthDate)}`}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold" style={{ color: cat.colorDeep }}>
                      {cat.label}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
          {layout.clusters.map((c) => (
            <button
              key={`${c.from}-${c.items.length}`}
              type="button"
              className="absolute flex -translate-x-1/2 items-center justify-center rounded-full bg-ink px-2 py-1 text-[11px] font-bold text-bg shadow-lift transition hover:scale-110"
              style={{ left: c.x, top: 36, minWidth: 30 }}
              onClick={() => (c.items.length === 1 ? openEvent(c.items[0].id) : zoomToRange(c.from - 3 * DAY_IN_MS, c.to + 3 * DAY_IN_MS))}
              aria-label={`${c.items.length} memórias agrupadas entre ${formatShortDate(timeToISO(c.from))} e ${formatShortDate(timeToISO(c.to))}. Aproximar.`}
              title={c.items
                .slice(0, 6)
                .map((i) => i.title)
                .join('\n')}
            >
              +{c.items.length}
            </button>
          ))}
        </div>

        {/* Minimapa */}
        <div className="border-t border-line bg-surface-2/60 px-3 py-2" data-no-print>
          <div
            ref={miniRef}
            className="relative h-10 cursor-pointer touch-none"
            onPointerDown={(e) => {
              (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              moveMini(e);
            }}
            onPointerMove={(e) => e.buttons && moveMini(e)}
            role="slider"
            aria-label="Minimapa da linha do tempo"
            aria-valuemin={domain[0]}
            aria-valuemax={domain[1]}
            aria-valuenow={(visible[0] + visible[1]) / 2}
            aria-valuetext={formatShortDate(timeToISO((visible[0] + visible[1]) / 2))}
            tabIndex={-1}
          >
            <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox={`0 0 ${density.counts.length} 40`} aria-hidden>
              {density.counts.map((c, i) =>
                c ? <rect key={i} x={i + 0.1} width={0.8} y={40 - (c / density.max) * 36} height={(c / density.max) * 36} className="fill-lilac" /> : null,
              )}
            </svg>
            <div
              className="absolute inset-y-0 rounded-lg border-2 border-ink/70 bg-ink/5"
              style={{ left: Math.max(0, base(visible[0])), width: Math.max(6, Math.min(width, base(visible[1])) - Math.max(0, base(visible[0]))) }}
            />
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-ink-faint">
        {pluralize(layout.inViewCount, 'memória visível', 'memórias visíveis')} · arraste para navegar, use a roda do mouse ou a pinça para aproximar. Números escuros agrupam
        memórias próximas — toque para aproximar.
        {undatedCount > 0 && ` ${pluralize(undatedCount, 'memória sem data não aparece', 'memórias sem data não aparecem')} neste eixo.`}
      </p>
    </div>
  );
}
