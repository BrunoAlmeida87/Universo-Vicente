/**
 * Timeline por categorias (swimlanes): uma faixa por área, eixo de tempo
 * compartilhado (data ou idade), reordenar/ocultar/expandir faixas, conexões
 * entre memórias, eventos simultâneos, seleção e comparação de intervalos.
 */
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarCheck2,
  ChevronDown,
  Eye,
  EyeOff,
  GitCompareArrows,
  Link2,
  Maximize2,
  Minus,
  MousePointer2,
  Plus,
  ScanSearch,
  SquareDashedMousePointer,
  X,
} from 'lucide-react';
import { Button, IconButton, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { CategoryIcon } from '@/components/ui/icons';
import { useBirthDate, useCategories, useReducedMotion, useToday, useIsDesktop } from '@/hooks/useAppData';
import { useSettings } from '@/stores/settings';
import { useUI } from '@/stores/ui';
import { useFilters } from '@/stores/filters';
import { useData } from '@/stores/data';
import { DAY_IN_MS, formatShortDate, isoToTime, isValidISODate, timeToISO } from '@/lib/dates';
import { eventAgeLabel, formatEventDate, sortEvents } from '@/domain/events';
import { safeAgeAt, formatAgeLabel } from '@/lib/age';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { Category, MemoryEvent } from '@/domain/schema';
import { ZOOM_PRESETS, assignLanes, clusterOverflow, dateTicks, ageTicks, nearestPreset, type ZoomPreset } from './timeScale';
import { useElementWidth, useTimeZoom } from './useTimeZoom';
import { timelineDomain } from './HorizontalTimeline';

const AXIS_H = 40;
const SIMULTANEOUS_DAYS = 3;

interface Placed {
  e: MemoryEvent;
  x: number;
  y: number;
  primary: boolean;
}

function rangeLabel(a: number, b: number) {
  return `${formatShortDate(timeToISO(Math.min(a, b)))} — ${formatShortDate(timeToISO(Math.max(a, b)))}`;
}

export default function SwimlaneTimeline({ events }: { events: MemoryEvent[] }) {
  const birthDate = useBirthDate();
  const today = useToday();
  const categories = useCategories();
  const reduced = useReducedMotion();
  const isDesktop = useIsDesktop();
  const openEvent = useUI((s) => s.openEvent);
  const patchFilter = useFilters((s) => s.patch);
  const skillLinks = useData((s) => s.skillLinks);
  const { swimlaneOrder, swimlaneHidden, swimlaneCollapsed, update } = useSettings();

  const LABEL_W = isDesktop ? 200 : 116;
  const wrapRef = useRef<HTMLDivElement>(null);
  const fullW = useElementWidth(wrapRef);
  const width = Math.max(0, fullW - LABEL_W);

  const [axis, setAxis] = useState<'data' | 'idade'>('data');
  const [showLinks, setShowLinks] = useState(true);
  const [selectMode, setSelectMode] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ a: number; b: number } | null>(null);
  const [selection, setSelection] = useState<[number, number] | null>(null);
  const [periodA, setPeriodA] = useState<[number, number] | null>(null);
  const [arrange, setArrange] = useState(false);

  const dated = useMemo(
    () =>
      sortEvents(
        events.filter((e) => e.date && isValidISODate(e.date)),
        'asc',
      ),
    [events],
  );
  const domain = useMemo(() => timelineDomain(dated, birthDate, today), [dated, birthDate, today]);
  const { scale, zoomToRange, centerOn, zoomBy, visible, spanDays } = useTimeZoom(wrapRef, {
    domain,
    width,
    wheelZoom: false,
    shiftSelects: true,
    reducedMotion: reduced,
    dragEnabled: !selectMode,
    minDays: 5,
    offset: LABEL_W,
  });

  // Ordem e visibilidade das faixas
  const lanes = useMemo(() => {
    const idx = (id: string) => {
      const i = swimlaneOrder.indexOf(id);
      return i < 0 ? 1000 : i;
    };
    return [...categories].sort((a, b) => idx(a.id) - idx(b.id) || a.order - b.order);
  }, [categories, swimlaneOrder]);
  const visibleLanes = lanes.filter((c) => !swimlaneHidden.includes(c.id));
  const hiddenLanes = lanes.filter((c) => swimlaneHidden.includes(c.id));

  const pxPerDay = width / Math.max(1, spanDays);
  const pill = pxPerDay >= 1.6;
  const itemW = pill ? 128 : 13;
  const rowH = pill ? 30 : 15;

  const layout = useMemo(() => {
    const placedById = new Map<string, Placed>();
    const lanesOut: Array<{
      cat: Category;
      top: number;
      height: number;
      placed: Placed[];
      clusters: ReturnType<typeof clusterOverflow<MemoryEvent>>;
      count: number;
      collapsed: boolean;
    }> = [];
    let top = AXIS_H;
    for (const cat of visibleLanes) {
      const mine = dated.filter((e) => e.categories.includes(cat.id) || e.primaryCategory === cat.id);
      const collapsed = swimlaneCollapsed.includes(cat.id);
      const inView = mine.map((e) => ({ e, x: scale(isoToTime(e.date!)), time: isoToTime(e.date!) })).filter((it) => it.x > -itemW && it.x < width + itemW);
      let placed: Placed[];
      let clusters: ReturnType<typeof clusterOverflow<MemoryEvent>> = [];
      let height: number;
      if (collapsed) {
        height = 34;
        placed = inView.map((it) => ({ e: it.e, x: it.x, y: top + 17, primary: (it.e.primaryCategory ?? it.e.categories[0]) === cat.id }));
      } else {
        const maxRows = pill ? 5 : 8;
        const assigned = assignLanes(
          inView.map((it) => ({ x: it.x, width: itemW })),
          maxRows,
          pill ? 6 : 2,
        );
        const rowsUsed = Math.max(1, ...assigned.map((l) => l + 1));
        height = Math.max(52, 18 + rowsUsed * rowH + 10);
        placed = inView
          .map((it, i) => ({ it, lane: assigned[i] }))
          .filter((p) => p.lane >= 0)
          .map(({ it, lane }) => ({ e: it.e, x: it.x, y: top + 14 + lane * rowH + rowH / 2, primary: (it.e.primaryCategory ?? it.e.categories[0]) === cat.id }));
        clusters = clusterOverflow(
          inView.filter((_, i) => assigned[i] < 0).map((it) => ({ x: it.x, time: it.time, item: it.e })),
          30,
        );
      }
      for (const p of placed) if (p.primary || !placedById.has(p.e.id)) placedById.set(p.e.id, p);
      lanesOut.push({ cat, top, height, placed, clusters, count: mine.length, collapsed });
      top += height;
    }
    return { lanes: lanesOut, total: top, placedById };
  }, [visibleLanes, dated, scale, width, itemW, rowH, pill, swimlaneCollapsed]);

  // Conexões: memórias relacionadas e ligações da árvore de conquistas
  const links = useMemo(() => {
    if (!showLinks) return [];
    const seen = new Set<string>();
    const out: Array<{ a: Placed; b: Placed; kind: 'related' | 'skill' }> = [];
    const add = (x: string, y: string, kind: 'related' | 'skill') => {
      const key = x < y ? `${x}|${y}` : `${y}|${x}`;
      if (seen.has(key)) return;
      seen.add(key);
      const a = layout.placedById.get(x);
      const b = layout.placedById.get(y);
      if (a && b) out.push({ a, b, kind });
    };
    for (const l of skillLinks) add(l.fromEventId, l.toEventId, 'skill');
    for (const e of dated) for (const r of e.relatedEvents) add(e.id, r, 'related');
    return out;
  }, [showLinks, skillLinks, dated, layout.placedById]);

  const hovered = hoverId ? (dated.find((e) => e.id === hoverId) ?? null) : null;
  const hoverWindow = useMemo(
    () => (hovered ? [isoToTime(hovered.date!) - SIMULTANEOUS_DAYS * DAY_IN_MS, isoToTime(hovered.date!) + SIMULTANEOUS_DAYS * DAY_IN_MS] : null),
    [hovered],
  );
  const simultaneous = useMemo(() => {
    if (!hovered || !hoverWindow) return [];
    return dated.filter((e) => e.id !== hovered.id && isoToTime(e.date!) >= hoverWindow[0] && isoToTime(e.date!) <= hoverWindow[1]);
  }, [hovered, hoverWindow, dated]);
  const simIds = new Set(simultaneous.map((e) => e.id));

  const ticks = useMemo(() => {
    const max = Math.max(3, Math.floor(width / 90));
    return axis === 'idade' && birthDate ? ageTicks(visible[0], visible[1], birthDate, max) : dateTicks(visible[0], visible[1], max);
  }, [visible, width, axis, birthDate]);

  // Seleção de intervalo (modo seleção ou Shift + arrastar)
  const timeAt = (clientX: number) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return scale.invert(clientX - rect.left - LABEL_W).getTime();
  };
  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!(selectMode || e.shiftKey)) return;
    if ((e.target as Element).closest('[data-no-zoom], button')) return;
    const t = timeAt(e.clientX);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ a: t, b: t });
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (drag) setDrag({ ...drag, b: timeAt(e.clientX) });
  };
  const onPointerUp = () => {
    if (!drag) return;
    const a = Math.min(drag.a, drag.b);
    const b = Math.max(drag.a, drag.b);
    setDrag(null);
    if (b - a >= DAY_IN_MS) setSelection([a, b]);
  };

  const countsIn = (range: [number, number]) => {
    const inRange = dated.filter((e) => {
      const t = isoToTime(e.date!);
      return t >= range[0] && t <= range[1];
    });
    const byCat = new Map<string, number>();
    for (const e of inRange) for (const c of new Set(e.categories.length ? e.categories : e.primaryCategory ? [e.primaryCategory] : [])) byCat.set(c, (byCat.get(c) ?? 0) + 1);
    return { total: inRange.length, firsts: inRange.filter((e) => e.isFirstTime).length, byCat };
  };
  const selStats = selection ? countsIn(selection) : null;
  const aStats = periodA ? countsIn(periodA) : null;

  const move = (id: string, dir: -1 | 1) => {
    const order = lanes.map((c) => c.id);
    const i = order.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    void update({ swimlaneOrder: order });
  };
  const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  if (!dated.length) {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        <EmptyState kind="telescope" title="Nenhuma memória datada com esses filtros" description="As faixas por categoria precisam de memórias com data." />
      </div>
    );
  }

  const selRect = drag ? [Math.min(drag.a, drag.b), Math.max(drag.a, drag.b)] : selection;
  const todayX = scale(isoToTime(today));

  return (
    <div className="px-4 sm:px-6 lg:px-10">
      <div className="mb-3 flex flex-wrap items-center gap-2" data-no-print>
        <Segmented<ZoomPreset>
          ariaLabel="Nível de zoom"
          size="sm"
          value={nearestPreset(spanDays)}
          options={(Object.keys(ZOOM_PRESETS) as ZoomPreset[]).map((k) => ({ value: k, label: ZOOM_PRESETS[k].label }))}
          onChange={(p) => centerOn((visible[0] + visible[1]) / 2, ZOOM_PRESETS[p].days)}
        />
        <IconButton label="Afastar" onClick={() => zoomBy(1 / 1.6)}>
          <Minus className="size-4" />
        </IconButton>
        <IconButton label="Aproximar" onClick={() => zoomBy(1.6)}>
          <Plus className="size-4" />
        </IconButton>
        <Button size="sm" icon={<CalendarCheck2 className="size-4" />} onClick={() => centerOn(isoToTime(today), Math.min(spanDays, 180))}>
          Hoje
        </Button>
        <Button size="sm" icon={<Maximize2 className="size-4" />} onClick={() => zoomToRange(domain[0], domain[1])}>
          Toda a vida
        </Button>
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
        <Button
          size="sm"
          variant={selectMode ? 'primary' : 'secondary'}
          icon={selectMode ? <SquareDashedMousePointer className="size-4" /> : <MousePointer2 className="size-4" />}
          onClick={() => setSelectMode((v) => !v)}
          aria-pressed={selectMode}
        >
          {selectMode ? 'Selecionando intervalo' : 'Selecionar intervalo'}
        </Button>
        <Button size="sm" variant={arrange ? 'subtle' : 'ghost'} icon={<ArrowUpDown className="size-4" />} onClick={() => setArrange((v) => !v)} aria-pressed={arrange}>
          Organizar faixas
        </Button>
        <Button size="sm" variant={showLinks ? 'subtle' : 'ghost'} icon={<Link2 className="size-4" />} onClick={() => setShowLinks((v) => !v)} aria-pressed={showLinks}>
          Conexões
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

      <div className="overflow-hidden rounded-[28px] border border-line bg-surface shadow-soft">
        <div
          ref={wrapRef}
          className={cn('relative touch-pan-y select-none', selectMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing')}
          style={{ height: layout.total + 8 }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => setHoverId(null)}
        >
          {/* grade e eixo */}
          <div className="pointer-events-none absolute top-0 right-0 bottom-0" style={{ left: LABEL_W }}>
            {ticks.map((t) => (
              <div key={t.time} className="absolute top-0 bottom-0" style={{ left: scale(t.time) }}>
                <div className={cn('absolute top-[30px] bottom-0 w-px', t.major ? 'bg-line-strong/70' : 'bg-line/70')} />
                <span className={cn('absolute top-2.5 -translate-x-1/2 whitespace-nowrap', t.major ? 'text-[12px] font-bold text-ink' : 'text-[11px] text-ink-faint')}>
                  {t.label}
                </span>
              </div>
            ))}
            {todayX > 0 && todayX < width && <div className="absolute top-[30px] bottom-0 w-px border-l border-dashed border-sky-deep" style={{ left: todayX }} />}
            {hoverWindow && (
              <div
                className="absolute top-[30px] bottom-0 bg-honey/20"
                style={{ left: scale(hoverWindow[0]), width: Math.max(2, scale(hoverWindow[1]) - scale(hoverWindow[0])) }}
              />
            )}
            {selRect && (
              <div
                className="absolute top-[30px] bottom-0 border-x-2 border-lilac-deep/70 bg-lilac/20"
                style={{ left: scale(selRect[0]), width: Math.max(2, scale(selRect[1]) - scale(selRect[0])) }}
              />
            )}
            {periodA && (
              <div
                className="absolute top-[30px] bottom-0 border-x-2 border-dashed border-terracotta/80 bg-terracotta/10"
                style={{ left: scale(periodA[0]), width: Math.max(2, scale(periodA[1]) - scale(periodA[0])) }}
              />
            )}
          </div>

          {/* faixas */}
          {layout.lanes.map((lane, i) => (
            <div key={lane.cat.id} className={cn('absolute inset-x-0 border-t border-line', i % 2 === 1 && 'bg-surface-2/35')} style={{ top: lane.top, height: lane.height }}>
              <div
                data-no-zoom
                className="group absolute inset-y-0 left-0 z-10 flex items-center gap-1.5 border-r border-line bg-surface/95 pr-1 pl-2.5 backdrop-blur"
                style={{ width: LABEL_W }}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${lane.cat.color}88` }}>
                  <CategoryIcon name={lane.cat.icon} className="size-3.5" style={{ color: lane.cat.colorDeep }} />
                </span>
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => void update({ swimlaneCollapsed: toggleIn(swimlaneCollapsed, lane.cat.id) })}
                  aria-expanded={!lane.collapsed}
                  title={lane.collapsed ? 'Expandir faixa' : 'Recolher faixa'}
                >
                  <span className="block text-[12.5px] leading-tight font-semibold text-ink [overflow-wrap:anywhere] line-clamp-2">{lane.cat.label}</span>
                  <span className="flex items-center gap-1 text-[10.5px] text-ink-faint tabular-nums">
                    {lane.count}
                    <ChevronDown className={cn('size-3 transition', lane.collapsed && '-rotate-90')} />
                  </span>
                </button>
                <span
                  className={cn(
                    'absolute top-1/2 right-1 flex -translate-y-1/2 items-center rounded-full border border-line bg-surface shadow-soft transition',
                    arrange
                      ? 'opacity-100'
                      : 'pointer-events-none opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100',
                  )}
                >
                  <button type="button" className="rounded-full p-1 hover:bg-surface-2" aria-label={`Subir ${lane.cat.label}`} onClick={() => move(lane.cat.id, -1)}>
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button type="button" className="rounded-full p-1 hover:bg-surface-2" aria-label={`Descer ${lane.cat.label}`} onClick={() => move(lane.cat.id, 1)}>
                    <ArrowDown className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    className="rounded-full p-1 hover:bg-surface-2"
                    aria-label={`Ocultar ${lane.cat.label}`}
                    onClick={() => void update({ swimlaneHidden: toggleIn(swimlaneHidden, lane.cat.id) })}
                  >
                    <EyeOff className="size-3.5" />
                  </button>
                </span>
              </div>
            </div>
          ))}

          {/* conexões */}
          {links.length > 0 && (
            <svg className="pointer-events-none absolute top-0" style={{ left: LABEL_W, width, height: layout.total }} aria-hidden>
              {links.map(({ a, b, kind }) => {
                const mx = (a.x + b.x) / 2;
                return (
                  <path
                    key={`${a.e.id}-${b.e.id}`}
                    d={`M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`}
                    fill="none"
                    strokeWidth={kind === 'skill' ? 1.6 : 1.1}
                    strokeDasharray={kind === 'skill' ? undefined : '3 3'}
                    className={cn(kind === 'skill' ? 'stroke-lilac-deep/50' : 'stroke-ink-faint/50', hoverId && (a.e.id === hoverId || b.e.id === hoverId) && 'stroke-ink')}
                  />
                );
              })}
            </svg>
          )}

          {/* itens */}
          <div className="absolute top-0 right-0 bottom-0 overflow-hidden" style={{ left: LABEL_W }}>
            {layout.lanes.map((lane) => (
              <div key={lane.cat.id}>
                {lane.placed.map((p) => {
                  const dim = hoverId && hoverId !== p.e.id && !simIds.has(p.e.id);
                  const hl = simIds.has(p.e.id);
                  const common = {
                    onClick: () => openEvent(p.e.id),
                    onPointerEnter: () => setHoverId(p.e.id),
                    onFocus: () => setHoverId(p.e.id),
                    'aria-label': `${p.e.title}, ${formatEventDate(p.e, 'short')}, ${lane.cat.label}`,
                  };
                  if (pill && !lane.collapsed)
                    return (
                      <button
                        key={`${lane.cat.id}-${p.e.id}`}
                        type="button"
                        {...common}
                        className={cn(
                          'absolute flex h-[24px] -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border py-0 pr-2 pl-1 text-left text-[11.5px] font-semibold transition',
                          p.primary ? 'border-transparent text-navy-900' : 'border-dashed border-line-strong bg-surface text-ink-soft',
                          dim && 'opacity-30',
                          hl && 'ring-2 ring-honey',
                        )}
                        style={{ left: p.x, top: p.y, width: itemW - 6, backgroundColor: p.primary ? `${lane.cat.color}` : undefined }}
                      >
                        <span className={cn('size-2 shrink-0 rounded-full', p.e.isFirstTime && 'shadow-glow')} style={{ backgroundColor: lane.cat.colorDeep }} />
                        <span className="truncate">{p.e.title}</span>
                      </button>
                    );
                  return (
                    <button
                      key={`${lane.cat.id}-${p.e.id}`}
                      type="button"
                      {...common}
                      className={cn(
                        'absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition hover:scale-150',
                        p.primary ? '' : 'ring-1 ring-inset ring-current opacity-70',
                        dim && 'opacity-25',
                        hl && 'ring-2 ring-honey',
                      )}
                      style={{
                        left: p.x,
                        top: p.y,
                        width: lane.collapsed ? 9 : 11,
                        height: lane.collapsed ? 9 : 11,
                        backgroundColor: p.primary ? lane.cat.colorDeep : `${lane.cat.color}`,
                        color: lane.cat.colorDeep,
                      }}
                    />
                  );
                })}
                {lane.clusters.map((c) => (
                  <button
                    key={`${lane.cat.id}-c${c.from}`}
                    type="button"
                    data-no-zoom
                    onClick={() => zoomToRange(c.from - 4 * DAY_IN_MS, c.to + 4 * DAY_IN_MS)}
                    className="absolute flex h-5 min-w-6 -translate-x-1/2 items-center justify-center rounded-full bg-ink px-1.5 text-[10px] font-bold text-bg"
                    style={{ left: c.x, top: lane.top + lane.height - 14 }}
                    aria-label={`${c.items.length} memórias agrupadas em ${lane.cat.label}. Aproximar.`}
                  >
                    +{c.items.length}
                  </button>
                ))}
              </div>
            ))}
          </div>

          {/* dica do item em foco */}
          {hovered && layout.placedById.get(hovered.id) && (
            <div
              className="pointer-events-none absolute z-20 w-64 rounded-2xl border border-line bg-surface p-3 shadow-lift"
              style={{
                left: Math.min(fullW - 270, Math.max(LABEL_W, LABEL_W + layout.placedById.get(hovered.id)!.x - 128)),
                top: Math.max(AXIS_H, layout.placedById.get(hovered.id)!.y - 110),
              }}
            >
              <p className="text-[13px] font-semibold text-ink">{hovered.title}</p>
              <p className="text-[11px] text-ink-faint">
                {formatEventDate(hovered, 'short')}
                {birthDate && ` · ${eventAgeLabel(hovered, birthDate)}`}
              </p>
              <p className="mt-1.5 text-[11px] text-ink-soft">
                {simultaneous.length
                  ? `${pluralize(simultaneous.length, 'memória simultânea', 'memórias simultâneas')} (±${SIMULTANEOUS_DAYS} dias), destacadas em dourado.`
                  : 'Nenhuma outra memória em ±3 dias.'}
              </p>
            </div>
          )}
        </div>
      </div>

      <p className="mt-2 text-xs text-ink-faint" data-no-print>
        Arraste para navegar · Ctrl + roda (ou pinça) para aproximar · Shift + arrastar para selecionar um intervalo. Pílulas tracejadas indicam categoria secundária; linhas
        contínuas são ligações da árvore de conquistas e tracejadas, memórias relacionadas.
      </p>

      {hiddenLanes.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-ink-faint">Faixas ocultas:</span>
          {hiddenLanes.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => void update({ swimlaneHidden: swimlaneHidden.filter((x) => x !== c.id) })}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink-soft hover:text-ink"
            >
              <Eye className="size-3.5" /> {c.label}
            </button>
          ))}
        </div>
      )}

      {/* Painel de seleção e comparação */}
      {(selection || periodA) && (
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {selection && selStats && (
            <div className="rounded-[24px] border border-line bg-surface p-5 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.16em] text-ink-faint uppercase">Intervalo selecionado</p>
                  <p className="mt-1 font-display text-xl text-ink">{rangeLabel(selection[0], selection[1])}</p>
                  {birthDate && (
                    <p className="text-xs text-ink-faint">
                      {(() => {
                        const a = safeAgeAt(birthDate, timeToISO(selection[0]));
                        const b = safeAgeAt(birthDate, timeToISO(selection[1]));
                        return a && b ? `${formatAgeLabel(a)} → ${formatAgeLabel(b)}` : '';
                      })()}
                    </p>
                  )}
                </div>
                <IconButton label="Limpar seleção" onClick={() => setSelection(null)}>
                  <X className="size-4" />
                </IconButton>
              </div>
              <p className="mt-3 text-sm text-ink-soft">
                {pluralize(selStats.total, 'memória', 'memórias')}, {pluralize(selStats.firsts, 'primeira vez', 'primeiras vezes')}.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" icon={<ScanSearch className="size-4" />} onClick={() => zoomToRange(selection[0], selection[1])}>
                  Aproximar
                </Button>
                <Button size="sm" onClick={() => patchFilter({ dateFrom: timeToISO(selection[0]), dateTo: timeToISO(selection[1]) })}>
                  Filtrar o app por este intervalo
                </Button>
                <Button
                  size="sm"
                  variant="gold"
                  icon={<GitCompareArrows className="size-4" />}
                  onClick={() => {
                    setPeriodA(selection);
                    setSelection(null);
                    setSelectMode(true);
                  }}
                >
                  {periodA ? 'Trocar período A' : 'Comparar com outro período'}
                </Button>
              </div>
            </div>
          )}
          {periodA && aStats && (
            <div className="rounded-[24px] border border-line bg-surface p-5 shadow-soft lg:col-span-1">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.16em] text-ink-faint uppercase">Comparação de períodos</p>
                  <p className="mt-1 text-sm text-ink">
                    <span className="font-semibold text-terracotta-deep dark:text-terracotta">A:</span> {rangeLabel(periodA[0], periodA[1])}
                  </p>
                  <p className="text-sm text-ink">
                    <span className="font-semibold text-lilac-deep">B:</span> {selection ? rangeLabel(selection[0], selection[1]) : 'selecione outro intervalo na linha do tempo'}
                  </p>
                </div>
                <IconButton label="Encerrar comparação" onClick={() => setPeriodA(null)}>
                  <X className="size-4" />
                </IconButton>
              </div>
              {selStats && (
                <div className="mt-4 space-y-1.5">
                  {lanes
                    .filter((c) => (aStats.byCat.get(c.id) ?? 0) + (selStats.byCat.get(c.id) ?? 0) > 0)
                    .map((c) => {
                      const a = aStats.byCat.get(c.id) ?? 0;
                      const b = selStats.byCat.get(c.id) ?? 0;
                      const max = Math.max(1, ...lanes.map((x) => Math.max(aStats.byCat.get(x.id) ?? 0, selStats.byCat.get(x.id) ?? 0)));
                      return (
                        <div key={c.id} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-2 text-xs">
                          <span className="truncate text-ink-soft">{c.label}</span>
                          <span className="space-y-0.5">
                            <span className="flex items-center gap-1.5">
                              <span className="h-2 rounded-full bg-terracotta" style={{ width: `${(a / max) * 100}%`, minWidth: a ? 4 : 0 }} />
                              <span className="font-semibold text-ink tabular-nums">{a}</span>
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span className="h-2 rounded-full bg-lilac" style={{ width: `${(b / max) * 100}%`, minWidth: b ? 4 : 0 }} />
                              <span className="font-semibold text-ink tabular-nums">{b}</span>
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  <p className="pt-2 text-xs text-ink-faint">
                    Total: A {aStats.total} · B {selStats.total}. Mostra quantos registros a família fez em cada período — não mede o ritmo do desenvolvimento.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
