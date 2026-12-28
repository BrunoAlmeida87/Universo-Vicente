import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Info, SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Field, Input, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { ActiveFilterBar } from '@/components/filters/FilterPanel';
import { ChartCard, Legend, TooltipBox } from '@/features/dashboard/ChartCard';
import { inkOn, useCategorySlots, useChartTheme, type ChartTheme } from '@/features/dashboard/chartTheme';
import { useActiveEvents, useActivePeople, useBirthDate, useCategoryMap, useFilterContext, useFilteredEvents, useToday } from '@/hooks/useAppData';
import { useFilters } from '@/stores/filters';
import { useUI } from '@/stores/ui';
import { useData } from '@/stores/data';
import { applyFilter, countActiveFilters, toggleValue } from '@/lib/filters';
import { countByAgeMonth, countByMonth, countByWeek, countMedia, cumulative, dailyCounts } from '@/lib/stats';
import { addDays, addMonths, diffDays, endOfMonth, formatShortDate, MONTHS_SHORT_PT, startOfMonth, startOfWeek, weekday, WEEKDAYS_SHORT_PT } from '@/lib/dates';
import { safeAgeAt, formatMonthsShort } from '@/lib/age';
import { formatNumber, pluralize } from '@/lib/text';
import { useElementWidth } from '@/features/timeline/useTimeZoom';
import type { MemoryEvent } from '@/domain/schema';

const OTHER_ID = '__outras';
const fmt = (n: number) => formatNumber(n);

function axisProps(theme: ChartTheme) {
  return { tick: { fill: theme.textSoft, fontSize: 11 }, tickLine: false, axisLine: { stroke: theme.axis } } as const;
}

/* ------------------------------------------------------------------ */
/* Peças                                                               */
/* ------------------------------------------------------------------ */

function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card className="p-4">
      <p className="text-[12.5px] font-semibold text-ink-faint">{label}</p>
      <p className="mt-1 text-[26px] leading-none font-semibold text-ink">{value}</p>
      {note && <p className="mt-1.5 text-[11.5px] text-ink-faint">{note}</p>}
    </Card>
  );
}

function useMonthToggle() {
  const filter = useFilters((s) => s.filter);
  const patch = useFilters((s) => s.patch);
  return (key: string) => {
    const from = `${key}-01`;
    const to = endOfMonth(from);
    if (filter.dateFrom === from && filter.dateTo === to) patch({ dateFrom: null, dateTo: null });
    else patch({ dateFrom: from, dateTo: to });
  };
}

/* ------------------------------------------------------------------ */
/* Gráficos                                                            */
/* ------------------------------------------------------------------ */

function MonthlyBars({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const data = useMemo(() => countByMonth(events), [events]);
  const toggleMonth = useMonthToggle();
  const filter = useFilters((s) => s.filter);
  const selected = filter.dateFrom && filter.dateTo === endOfMonth(filter.dateFrom) && filter.dateFrom.endsWith('-01') ? filter.dateFrom.slice(0, 7) : null;
  return (
    <ChartCard
      theme={theme}
      title="Registros por mês"
      description="Clique em um mês para filtrar todo o aplicativo por ele."
      table={{ columns: ['Mês', 'Registros', 'Primeiras vezes'], rows: data.map((d) => [d.label, d.count, d.firsts]) }}
    >
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="label" {...axisProps(theme)} interval="preserveStartEnd" minTickGap={18} />
            <YAxis allowDecimals={false} {...axisProps(theme)} axisLine={false} width={40} />
            <Tooltip
              cursor={{ fill: theme.grid, opacity: 0.5 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                return d ? (
                  <TooltipBox
                    title={d.label}
                    rows={[
                      { label: pluralize(d.count, 'registro', 'registros').replace(/^\d+ /, ''), value: d.count, color: theme.series[0] },
                      { label: 'primeiras vezes', value: d.firsts },
                    ]}
                    hint="Clique para filtrar"
                  />
                ) : null;
              }}
            />
            <Bar
              dataKey="count"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
              onClick={(d) => toggleMonth((d.payload as { key: string }).key)}
              className="cursor-pointer"
            >
              {data.map((d) => (
                <Cell key={d.key} fill={theme.series[0]} fillOpacity={selected && selected !== d.key ? 0.35 : 1} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

function CumulativeLines({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const data = useMemo(() => {
    let firsts = 0;
    return cumulative(countByMonth(events)).map((d) => ({ ...d, firstsTotal: (firsts += d.firsts) }));
  }, [events]);
  const last = data.at(-1);
  return (
    <ChartCard
      theme={theme}
      title="Total acumulado"
      description="Quantas memórias e primeiras vezes foram registradas até cada mês."
      table={{ columns: ['Mês', 'Memórias (acumulado)', 'Primeiras vezes (acumulado)'], rows: data.map((d) => [d.label, d.total, d.firstsTotal]) }}
      legend={
        <Legend
          items={[
            { id: 'total', label: 'Memórias', color: theme.series[0], shape: 'line' },
            { id: 'firsts', label: 'Primeiras vezes', color: theme.series[1], shape: 'line' },
          ]}
        />
      }
    >
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="label" {...axisProps(theme)} interval="preserveStartEnd" minTickGap={24} />
            <YAxis allowDecimals={false} {...axisProps(theme)} axisLine={false} width={40} />
            <Tooltip
              cursor={{ stroke: theme.axis, strokeWidth: 1 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                return d ? (
                  <TooltipBox
                    title={`Até ${d.label}`}
                    rows={[
                      { label: 'memórias', value: d.total, color: theme.series[0] },
                      { label: 'primeiras vezes', value: d.firstsTotal, color: theme.series[1] },
                    ]}
                  />
                ) : null;
              }}
            />
            <Line
              type="monotone"
              dataKey="total"
              stroke={theme.series[0]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: theme.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="firstsTotal"
              stroke={theme.series[1]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: theme.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {last && (
        <p className="mt-2 text-xs text-ink-faint">
          {fmt(last.total)} memórias e {fmt(last.firstsTotal)} primeiras vezes no recorte.
        </p>
      )}
    </ChartCard>
  );
}

function StackedAreas({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const slots = useCategorySlots(theme);
  const filter = useFilters((s) => s.filter);
  const patch = useFilters((s) => s.patch);
  const keys = [...slots.named.map((c) => c.id), OTHER_ID];
  const data = useMemo(() => {
    const months = countByMonth(events);
    const rows = new Map(months.map((m) => [m.key, { key: m.key, label: m.label, ...Object.fromEntries(keys.map((k) => [k, 0])) } as Record<string, number | string>]));
    for (const e of events) {
      if (!e.date) continue;
      const row = rows.get(e.date.slice(0, 7));
      if (!row) continue;
      const cat = e.primaryCategory ?? e.categories[0];
      const k = cat && slots.isNamed(cat) ? cat : OTHER_ID;
      row[k] = (row[k] as number) + 1;
    }
    // Acumulado: cada área mostra quantas memórias daquela categoria existem até o mês.
    const running = Object.fromEntries(keys.map((k) => [k, 0]));
    return [...rows.values()].map((r) => {
      for (const k of keys) r[k] = running[k] += r[k] as number;
      return r;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, slots]);
  const items = [...slots.named.map((c) => ({ id: c.id, label: c.label, color: slots.colorOf(c.id) })), { id: OTHER_ID, label: 'Outras', color: theme.other }];
  return (
    <ChartCard
      theme={theme}
      title="Memórias acumuladas por área"
      description="Total acumulado por categoria principal (cada memória conta uma vez). Clique na legenda para filtrar."
      table={{ columns: ['Mês', ...items.map((i) => i.label)], rows: data.map((d) => [d.label as string, ...keys.map((k) => d[k] as number)]) }}
      legend={<Legend items={items} active={filter.categories} onSelect={(id) => patch({ categories: toggleValue(filter.categories, id) })} />}
    >
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="label" {...axisProps(theme)} interval="preserveStartEnd" minTickGap={24} />
            <YAxis allowDecimals={false} {...axisProps(theme)} axisLine={false} width={40} />
            <Tooltip
              cursor={{ stroke: theme.axis, strokeWidth: 1 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as Record<string, number | string> | undefined) : undefined;
                if (!d) return null;
                const rows = items.map((i) => ({ label: i.label, value: d[i.id] as number, color: i.color })).filter((r) => r.value > 0);
                return <TooltipBox title={`Até ${String(d.label)}`} rows={rows.length ? rows.reverse() : [{ label: 'registros', value: 0 }]} />;
              }}
            />
            {keys.map((k) => (
              <Area
                key={k}
                type="monotone"
                dataKey={k}
                stackId="1"
                stroke={theme.surface}
                strokeWidth={1.5}
                fill={k === OTHER_ID ? theme.other : slots.colorOf(k)}
                fillOpacity={k === OTHER_ID ? 0.5 : 0.78}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

function CategoryDonut({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const slots = useCategorySlots(theme);
  const catMap = useCategoryMap();
  const filter = useFilters((s) => s.filter);
  const patch = useFilters((s) => s.patch);
  const all = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) {
      const c = e.primaryCategory ?? e.categories[0];
      if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return [...counts.entries()].map(([id, count]) => ({ id, label: catMap.get(id)?.label ?? id, count })).sort((a, b) => b.count - a.count);
  }, [events, catMap]);
  // No máximo 6 fatias com nome + "Outras".
  const named = all.filter((c) => slots.isNamed(c.id));
  const rest = all.filter((c) => !named.includes(c)).reduce((a, c) => a + c.count, 0);
  const slices = [...named.map((c) => ({ ...c, color: slots.colorOf(c.id) })), ...(rest ? [{ id: OTHER_ID, label: 'Outras', count: rest, color: theme.other }] : [])];
  const total = all.reduce((a, c) => a + c.count, 0);
  return (
    <ChartCard
      theme={theme}
      title="Categoria principal"
      description="Proporção das memórias no recorte. Clique em uma fatia para filtrar."
      table={{ columns: ['Categoria', 'Memórias', '%'], rows: all.map((c) => [c.label, c.count, `${Math.round((c.count / Math.max(total, 1)) * 100)}%`]) }}
    >
      <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
        <div className="relative mx-auto size-44">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="count"
                nameKey="label"
                innerRadius="62%"
                outerRadius="100%"
                paddingAngle={slices.length > 1 ? 1.5 : 0}
                stroke={theme.surface}
                strokeWidth={2}
                isAnimationActive={false}
                onClick={(d) => (d.payload as { id: string }).id !== OTHER_ID && patch({ categories: toggleValue(filter.categories, (d.payload as { id: string }).id) })}
              >
                {slices.map((s) => (
                  <Cell key={s.id} fill={s.color} className={s.id !== OTHER_ID ? 'cursor-pointer' : undefined} />
                ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  const d = active ? (payload?.[0]?.payload as (typeof slices)[number] | undefined) : undefined;
                  return d ? (
                    <TooltipBox title={d.label} rows={[{ label: `${Math.round((d.count / Math.max(total, 1)) * 100)}% do recorte`, value: d.count, color: d.color }]} />
                  ) : null;
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-semibold text-ink">{fmt(total)}</span>
            <span className="text-[11px] text-ink-faint">memórias</span>
          </div>
        </div>
        <ul className="space-y-1.5 text-[13px]">
          {slices.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: s.color }} />
              {s.id === OTHER_ID ? (
                <span className="flex-1 text-ink-soft">Outras ({all.length - named.length})</span>
              ) : (
                <button
                  type="button"
                  className="flex-1 truncate text-left text-ink-soft hover:text-ink"
                  onClick={() => patch({ categories: toggleValue(filter.categories, s.id) })}
                >
                  {s.label}
                </button>
              )}
              <span className="font-semibold text-ink tabular-nums">{s.count}</span>
              <span className="w-10 text-right text-ink-faint tabular-nums">{Math.round((s.count / Math.max(total, 1)) * 100)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}

interface TileProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  name?: string;
  count?: number;
  color?: string;
}

function CategoryTreemap({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const slots = useCategorySlots(theme);
  const catMap = useCategoryMap();
  const filter = useFilters((s) => s.filter);
  const patch = useFilters((s) => s.patch);
  const data = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) for (const c of e.categories) counts.set(c, (counts.get(c) ?? 0) + 1);
    return [...counts.entries()].map(([id, count]) => ({ id, name: catMap.get(id)?.label ?? id, count, color: slots.colorOf(id) })).sort((a, b) => b.count - a.count);
  }, [events, catMap, slots]);
  const Tile = (p: TileProps) => {
    const { x = 0, y = 0, width = 0, height = 0, name = '', count = 0, color = theme.other } = p;
    const fits = width > 64 && height > 34;
    return (
      <g>
        <rect x={x} y={y} width={width} height={height} rx={4} fill={color} stroke={theme.surface} strokeWidth={2} />
        {fits && (
          <>
            <text x={x + 8} y={y + 18} fill={inkOn(color)} fontSize={12} fontWeight={600}>
              {name.length * 6.6 > width - 14 ? `${name.slice(0, Math.max(3, Math.floor((width - 20) / 6.6)))}…` : name}
            </text>
            <text x={x + 8} y={y + 33} fill={inkOn(color)} fontSize={11} opacity={0.9}>
              {count}
            </text>
          </>
        )}
      </g>
    );
  };
  return (
    <ChartCard
      theme={theme}
      title="Todas as categorias"
      description="Uma memória pode estar em várias categorias. Clique para filtrar."
      table={{ columns: ['Categoria', 'Memórias'], rows: data.map((d) => [d.name, d.count]) }}
    >
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <Treemap
            data={data}
            dataKey="count"
            nameKey="name"
            isAnimationActive={false}
            content={<Tile />}
            onClick={(node) => patch({ categories: toggleValue(filter.categories, (node as unknown as { id: string }).id) })}
          >
            <Tooltip
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                return d ? <TooltipBox title={d.name} rows={[{ label: 'memórias', value: d.count, color: d.color }]} hint="Clique para filtrar" /> : null;
              }}
            />
          </Treemap>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

function CalendarHeat({ events, theme, today }: { events: MemoryEvent[]; theme: ChartTheme; today: string }) {
  const patch = useFilters((s) => s.patch);
  const [hover, setHover] = useState<{ date: string; count: number; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const width = useElementWidth(box);
  const end = today;
  const start = startOfWeek(addDays(end, -364));
  const daily = useMemo(() => dailyCounts(events), [events]);
  const total = diffDays(start, end) + 1;
  const weeks = Math.ceil(total / 7);
  const GAP = 2;
  const LEFT = 30;
  // As células acompanham a largura do cartão (entre 9 e 16 px); abaixo disso, rola.
  const CELL = Math.max(9, Math.min(16, Math.floor((width - LEFT) / weeks) - GAP));
  const binOf = (n: number) => (n <= 0 ? -1 : Math.min(n, 5) - 1);
  const cells = useMemo(() => {
    const out: Array<{ date: string; count: number; w: number; d: number }> = [];
    for (let i = 0; i < total; i++) {
      const date = addDays(start, i);
      out.push({ date, count: daily.get(date)?.length ?? 0, w: Math.floor(i / 7), d: weekday(date) });
    }
    return out;
  }, [start, total, daily]);
  // Rótulo no primeiro dia de cada mês; descarta o rótulo inicial se o próximo estiver perto demais.
  const monthLabels = cells
    .filter((c) => c.date.endsWith('-01'))
    .map((c) => ({ w: c.w, label: MONTHS_SHORT_PT[Number(c.date.slice(5, 7)) - 1] }))
    .filter((m, i, arr) => i === 0 || m.w - arr[i - 1].w >= 3);
  const daysWith = cells.filter((c) => c.count > 0).length;
  const W = LEFT + weeks * (CELL + GAP);
  const H = 18 + 7 * (CELL + GAP);
  useEffect(() => {
    // Em telas estreitas, começa mostrando os meses mais recentes.
    const el = box.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = el.scrollWidth;
  }, [W]);
  return (
    <ChartCard
      theme={theme}
      title="Dias com registros"
      description={`Últimos 12 meses · ${pluralize(daysWith, 'dia com registro', 'dias com registro')}. Clique em um dia para filtrar.`}
      table={{ columns: ['Data', 'Registros'], rows: cells.filter((c) => c.count > 0).map((c) => [formatShortDate(c.date), c.count]) }}
      legend={
        <div className="flex items-center gap-1.5 text-[11.5px] text-ink-faint">
          <span>Nenhum</span>
          <span className="size-3 rounded-[3px]" style={{ backgroundColor: theme.empty }} />
          <span className="ml-2">1</span>
          {theme.heat.map((c) => (
            <span key={c} className="size-3 rounded-[3px]" style={{ backgroundColor: c }} />
          ))}
          <span>5 ou mais</span>
        </div>
      }
    >
      <div ref={box} className="relative overflow-x-auto pb-1">
        {width > 0 && (
          <svg width={W} height={H} role="img" aria-label={`Mapa de calor: ${daysWith} dias com registros nos últimos 12 meses`} onPointerLeave={() => setHover(null)}>
            {monthLabels.map((m) => (
              <text key={`${m.w}-${m.label}`} x={LEFT + m.w * (CELL + GAP)} y={10} fontSize={10.5} fill={theme.textSoft}>
                {m.label}
              </text>
            ))}
            {[1, 3, 5].map((d) => (
              <text key={d} x={0} y={18 + d * (CELL + GAP) + CELL * 0.8} fontSize={10.5} fill={theme.textSoft}>
                {WEEKDAYS_SHORT_PT[d]}
              </text>
            ))}
            {cells.map((c) => {
              const bin = binOf(c.count);
              const x = LEFT + c.w * (CELL + GAP);
              const y = 18 + c.d * (CELL + GAP);
              return (
                <rect
                  key={c.date}
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  rx={3}
                  fill={bin < 0 ? theme.empty : theme.heat[bin]}
                  className={c.count ? 'cursor-pointer' : undefined}
                  onPointerEnter={() => setHover({ date: c.date, count: c.count, x, y })}
                  onClick={() => c.count && patch({ dateFrom: c.date, dateTo: c.date })}
                />
              );
            })}
            {hover && <rect x={hover.x - 1} y={hover.y - 1} width={CELL + 2} height={CELL + 2} rx={3.5} fill="none" stroke={theme.text} strokeWidth={1.5} pointerEvents="none" />}
          </svg>
        )}
        {hover && (
          <div className="absolute z-10" style={{ left: Math.max(0, Math.min(hover.x + 16, W - 160)), top: hover.y + CELL + 4 }}>
            <TooltipBox
              title={formatShortDate(hover.date)}
              rows={[{ label: hover.count === 1 ? 'registro' : 'registros', value: hover.count }]}
              hint={hover.count ? 'Clique para filtrar' : undefined}
            />
          </div>
        )}
      </div>
    </ChartCard>
  );
}

function AgeScatter({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const birthDate = useBirthDate();
  const openEvent = useUI((s) => s.openEvent);
  const points = useMemo(() => {
    if (!birthDate) return [];
    return events.flatMap((e, i) => {
      const age = safeAgeAt(birthDate, e.date);
      // Sem importância informada não há posição vertical honesta: o ponto fica de fora (e é contado abaixo).
      if (!age || age.beforeBirth || e.importance === null) return [];
      // Pequeno deslocamento vertical determinístico para separar pontos iguais.
      const jitter = (((i * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
      return [
        { x: +(age.totalDays / 30.4375).toFixed(2), y: e.importance + jitter * 0.5, importance: e.importance, id: e.id, title: e.title, first: e.isFirstTime, date: e.date! },
      ];
    });
  }, [events, birthDate]);
  if (!birthDate)
    return (
      <Card className="p-5">
        <h3 className="font-display text-lg text-ink">Idade e importância afetiva</h3>
        <p className="mt-2 text-sm text-ink-faint">Informe a data de nascimento nas configurações para ver este gráfico.</p>
      </Card>
    );
  const unrated = events.filter((e) => e.importance === null).length;
  if (!points.length)
    return (
      <Card className="p-5">
        <h3 className="font-display text-lg text-ink">Idade e importância afetiva</h3>
        <p className="mt-2 text-sm text-ink-faint">
          {unrated
            ? `A importância afetiva não foi informada ${unrated === 1 ? 'na memória deste recorte' : `nas ${unrated} memórias deste recorte`}. Ela pode ser atribuída ao editar cada memória.`
            : 'Nenhuma memória com data neste recorte.'}
        </p>
      </Card>
    );
  const maxX = Math.max(1, ...points.map((p) => p.x));
  const step = maxX > 36 ? 12 : maxX > 12 ? 6 : 3;
  const ageTicks = Array.from({ length: Math.floor(maxX / step) + 1 }, (_, i) => i * step);
  const firsts = points.filter((p) => p.first);
  const others = points.filter((p) => !p.first);
  const Dot = (color: string) =>
    function DotShape(props: { cx?: number; cy?: number }) {
      const { cx = 0, cy = 0 } = props;
      return (
        <g className="cursor-pointer">
          <circle cx={cx} cy={cy} r={12} fill="transparent" />
          <circle cx={cx} cy={cy} r={4.5} fill={color} stroke={theme.surface} strokeWidth={2} />
        </g>
      );
    };
  return (
    <ChartCard
      theme={theme}
      title="Idade e importância afetiva"
      description={`Cada ponto é uma memória. A importância é a que a família atribuiu — não é uma medida de desenvolvimento. Clique para abrir.${unrated ? ` ${unrated === 1 ? '1 memória sem importância informada fica' : `${unrated} memórias sem importância informada ficam`} de fora.` : ''}`}
      table={{
        columns: ['Memória', 'Idade (meses)', 'Importância', 'Primeira vez'],
        rows: points.map((p) => [p.title, p.x.toFixed(1), p.importance ?? '', p.first === null ? 'não informado' : p.first ? 'sim' : 'não']),
      }}
      legend={
        <Legend
          items={[
            { id: 'f', label: 'Primeiras vezes', color: theme.series[1] },
            { id: 'o', label: 'Outras memórias', color: theme.series[0] },
          ]}
        />
      }
    >
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid stroke={theme.grid} />
            <XAxis
              type="number"
              dataKey="x"
              name="Idade"
              {...axisProps(theme)}
              domain={[0, 'dataMax']}
              ticks={ageTicks}
              tickFormatter={(v: number) => formatMonthsShort(Math.round(v))}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="Importância"
              domain={[0.5, 5.5]}
              ticks={[1, 2, 3, 4, 5]}
              tickFormatter={(v: number) => `★${v}`}
              {...axisProps(theme)}
              axisLine={false}
              width={44}
            />
            <ZAxis range={[60, 60]} />
            <Tooltip
              cursor={false}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof points)[number] | undefined) : undefined;
                return d ? (
                  <TooltipBox
                    title={formatShortDate(d.date)}
                    rows={[
                      { label: d.title, value: `★ ${d.importance}`, color: d.first ? theme.series[1] : theme.series[0] },
                      { label: 'de idade', value: formatMonthsShort(Math.floor(d.x)) },
                    ]}
                    hint="Clique para abrir"
                  />
                ) : null;
              }}
            />
            <Scatter data={others} shape={Dot(theme.series[0])} isAnimationActive={false} onClick={(p) => openEvent((p.payload as { id: string }).id)} />
            <Scatter data={firsts} shape={Dot(theme.series[1])} isAnimationActive={false} onClick={(p) => openEvent((p.payload as { id: string }).id)} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

function WeeklySeries({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const data = useMemo(() => {
    const weeks = countByWeek(events);
    return weeks.map((w, i) => {
      const window = weeks.slice(Math.max(0, i - 3), i + 1);
      return { ...w, label: formatShortDate(w.key), avg: +(window.reduce((a, x) => a + x.count, 0) / window.length).toFixed(2) };
    });
  }, [events]);
  return (
    <ChartCard
      theme={theme}
      title="Série semanal"
      description="Registros por semana e média das últimas 4 semanas. Arraste a barra inferior para aproximar um período."
      table={{ columns: ['Semana de', 'Registros', 'Média 4 semanas'], rows: data.map((d) => [d.label, d.count, d.avg]) }}
      legend={
        <Legend
          items={[
            { id: 'c', label: 'Registros na semana', color: theme.series[0], shape: 'line' },
            { id: 'a', label: 'Média de 4 semanas', color: theme.series[1], shape: 'line' },
          ]}
        />
      }
    >
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="label" {...axisProps(theme)} interval="preserveStartEnd" minTickGap={40} />
            <YAxis allowDecimals={false} {...axisProps(theme)} axisLine={false} width={40} />
            <Tooltip
              cursor={{ stroke: theme.axis, strokeWidth: 1 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                return d ? (
                  <TooltipBox
                    title={`Semana de ${d.label}`}
                    rows={[
                      { label: 'registros', value: d.count, color: theme.series[0] },
                      { label: 'média de 4 semanas', value: d.avg.toLocaleString('pt-BR'), color: theme.series[1] },
                    ]}
                  />
                ) : null;
              }}
            />
            <Line type="linear" dataKey="count" stroke={theme.series[0]} strokeWidth={1.5} strokeOpacity={0.8} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="avg" stroke={theme.series[1]} strokeWidth={2} dot={false} isAnimationActive={false} />
            {data.length > 12 && <Brush dataKey="label" height={22} stroke={theme.axis} fill={theme.surface} travellerWidth={8} tickFormatter={() => ''} />}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

function AgeMonthBars({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const birthDate = useBirthDate();
  const data = useMemo(
    () => countByAgeMonth(events, birthDate).map((d) => ({ ...d, label: formatMonthsShort(d.month) === '0' ? '0m' : formatMonthsShort(d.month) })),
    [events, birthDate],
  );
  if (!birthDate)
    return (
      <Card className="p-5">
        <h3 className="font-display text-lg text-ink">Registros por mês de vida</h3>
        <p className="mt-2 text-sm text-ink-faint">Informe a data de nascimento nas configurações para ver este gráfico.</p>
      </Card>
    );
  return (
    <ChartCard
      theme={theme}
      title="Registros por mês de vida"
      description="Quantas memórias foram registradas em cada mês de idade (0m = primeiro mês)."
      table={{ columns: ['Idade', 'Registros', 'Primeiras vezes'], rows: data.map((d) => [d.label, d.count, d.firsts]) }}
      legend={
        <Legend
          items={[
            { id: 'o', label: 'Outras memórias', color: theme.series[0] },
            { id: 'f', label: 'Primeiras vezes', color: theme.series[1] },
          ]}
        />
      }
    >
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.map((d) => ({ ...d, others: d.count - d.firsts }))} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="label" {...axisProps(theme)} interval="preserveStartEnd" minTickGap={18} />
            <YAxis allowDecimals={false} {...axisProps(theme)} axisLine={false} width={40} />
            <Tooltip
              cursor={{ fill: theme.grid, opacity: 0.5 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                return d ? (
                  <TooltipBox
                    title={`Com ${d.label} de idade`}
                    rows={[
                      { label: 'registros no total', value: d.count },
                      { label: 'primeiras vezes', value: d.firsts, color: theme.series[1] },
                      { label: 'outras memórias', value: d.count - d.firsts, color: theme.series[0] },
                    ]}
                  />
                ) : null;
              }}
            />
            <Bar dataKey="others" stackId="a" fill={theme.series[0]} maxBarSize={24} stroke={theme.surface} strokeWidth={1} isAnimationActive={false} />
            <Bar dataKey="firsts" stackId="a" fill={theme.series[1]} maxBarSize={24} radius={[4, 4, 0, 0]} stroke={theme.surface} strokeWidth={1} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

function PeopleBars({ events, theme }: { events: MemoryEvent[]; theme: ChartTheme }) {
  const people = useActivePeople();
  const filter = useFilters((s) => s.filter);
  const patch = useFilters((s) => s.patch);
  const data = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) for (const p of e.people) counts.set(p, (counts.get(p) ?? 0) + 1);
    return people
      .map((p) => ({ id: p.id, label: p.nickname || p.name, count: counts.get(p.id) ?? 0 }))
      .filter((p) => p.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [events, people]);
  return (
    <ChartCard
      theme={theme}
      title="Quem aparece nas memórias"
      description="Pessoas presentes nos registros do recorte. Clique para filtrar."
      table={{ columns: ['Pessoa', 'Memórias'], rows: data.map((d) => [d.label, d.count]) }}
    >
      <div style={{ height: Math.max(120, data.length * 30 + 10) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 32, left: 0, bottom: 0 }} barCategoryGap={6}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="label" width={124} tick={{ fill: theme.textSoft, fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: theme.grid, opacity: 0.5 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                return d ? <TooltipBox title={d.label} rows={[{ label: 'memórias', value: d.count, color: theme.series[0] }]} hint="Clique para filtrar" /> : null;
              }}
            />
            <Bar
              dataKey="count"
              maxBarSize={18}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
              label={{ position: 'right', fill: theme.textSoft, fontSize: 11 }}
              onClick={(d) => patch({ people: toggleValue(filter.people, (d.payload as { id: string }).id) })}
              className="cursor-pointer"
            >
              {data.map((d) => (
                <Cell key={d.id} fill={theme.series[0]} fillOpacity={filter.people.length && !filter.people.includes(d.id) ? 0.35 : 1} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* Comparação de períodos                                              */
/* ------------------------------------------------------------------ */

type Preset = 'mes' | '30d' | '90d' | 'ano' | 'livre';

function presetRanges(preset: Preset, today: string, custom: { a: [string, string]; b: [string, string] }) {
  if (preset === 'mes') {
    const a0 = startOfMonth(today);
    const b0 = addMonths(a0, -1);
    return { a: [a0, today], b: [b0, endOfMonth(b0)] } as const;
  }
  if (preset === '30d' || preset === '90d') {
    const n = preset === '30d' ? 30 : 90;
    return { a: [addDays(today, -(n - 1)), today], b: [addDays(today, -(2 * n - 1)), addDays(today, -n)] } as const;
  }
  if (preset === 'ano') return { a: [addDays(today, -364), today], b: [addDays(today, -729), addDays(today, -365)] } as const;
  return custom;
}

function PeriodComparison({ theme, today }: { theme: ChartTheme; today: string }) {
  const all = useActiveEvents();
  const filter = useFilters((s) => s.filter);
  const ctx = useFilterContext();
  const catMap = useCategoryMap();
  const [preset, setPreset] = useState<Preset>('90d');
  const [custom, setCustom] = useState<{ a: [string, string]; b: [string, string] }>({ a: [addDays(today, -29), today], b: [addDays(today, -59), addDays(today, -30)] });
  const ranges = presetRanges(preset, today, custom);
  // Usa os demais filtros ativos, mas ignora os de data (o período é definido aqui).
  const base = useMemo(() => applyFilter(all, { ...filter, dateFrom: null, dateTo: null, years: [], months: [], days: [] }, ctx), [all, filter, ctx]);
  const pick = (r: readonly [string, string]) => base.filter((e) => e.date && e.date >= r[0] && e.date <= r[1]);
  const A = pick(ranges.a);
  const B = pick(ranges.b);
  const byCat = (list: MemoryEvent[]) => {
    const m = new Map<string, number>();
    for (const e of list) for (const c of e.categories) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  };
  const ca = byCat(A);
  const cb = byCat(B);
  const ids = [...new Set([...ca.keys(), ...cb.keys()])].sort((x, y) => (ca.get(y) ?? 0) + (cb.get(y) ?? 0) - ((ca.get(x) ?? 0) + (cb.get(x) ?? 0)));
  const rows = ids.map((id) => ({ id, label: catMap.get(id)?.label ?? id, a: ca.get(id) ?? 0, b: cb.get(id) ?? 0 }));
  const label = (r: readonly [string, string]) => `${formatShortDate(r[0])} – ${formatShortDate(r[1])}`;
  const stat = (list: MemoryEvent[]) => ({
    total: list.length,
    firsts: list.filter((e) => e.isFirstTime).length,
    media: list.reduce((a, e) => a + e.media.length, 0),
    days: new Set(list.map((e) => e.date)).size,
  });
  const sa = stat(A);
  const sb = stat(B);
  const seriesA = theme.series[0];
  const seriesB = theme.series[1];
  return (
    <ChartCard
      theme={theme}
      title="Comparar dois períodos"
      description="Mostra quanto foi registrado em cada período — não compara desenvolvimento."
      table={{ columns: ['Categoria', `A: ${label(ranges.a)}`, `B: ${label(ranges.b)}`], rows: rows.map((r) => [r.label, r.a, r.b]) }}
      legend={
        <div className="space-y-3">
          <Segmented<Preset>
            ariaLabel="Períodos"
            size="sm"
            value={preset}
            onChange={setPreset}
            options={[
              { value: 'mes', label: 'Este mês × anterior' },
              { value: '30d', label: '30 dias' },
              { value: '90d', label: '90 dias' },
              { value: 'ano', label: '12 meses' },
              { value: 'livre', label: 'Escolher datas' },
            ]}
          />
          {preset === 'livre' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(['a', 'b'] as const).map((k) => (
                <div key={k} className="grid grid-cols-2 gap-2">
                  <Field label={`Período ${k.toUpperCase()}: início`}>
                    <Input type="date" value={custom[k][0]} max={custom[k][1]} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, [k]: [e.target.value, c[k][1]] }))} />
                  </Field>
                  <Field label="fim">
                    <Input type="date" value={custom[k][1]} min={custom[k][0]} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, [k]: [c[k][0], e.target.value] }))} />
                  </Field>
                </div>
              ))}
            </div>
          )}
          <Legend
            items={[
              { id: 'a', label: `A · ${label(ranges.a)}`, color: seriesA },
              { id: 'b', label: `B · ${label(ranges.b)}`, color: seriesB },
            ]}
          />
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Memórias', sa.total, sb.total],
          ['Primeiras vezes', sa.firsts, sb.firsts],
          ['Fotos, vídeos e áudios', sa.media, sb.media],
          ['Dias com registro', sa.days, sb.days],
        ].map(([l, a, b]) => (
          <div key={l as string} className="rounded-2xl bg-surface-2/60 px-3 py-2.5">
            <p className="text-[11.5px] font-semibold text-ink-faint">{l}</p>
            <p className="mt-0.5 text-[15px] text-ink">
              <strong className="font-semibold">A {a}</strong> <span className="text-ink-faint">·</span> B {b}
            </p>
          </div>
        ))}
      </div>
      {rows.length ? (
        <div style={{ height: Math.max(140, rows.length * 34 + 10) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 28, left: 0, bottom: 0 }} barGap={2} barCategoryGap={8}>
              <CartesianGrid horizontal={false} stroke={theme.grid} />
              <XAxis type="number" allowDecimals={false} {...axisProps(theme)} />
              <YAxis type="category" dataKey="label" width={136} tick={{ fill: theme.textSoft, fontSize: 12 }} tickLine={false} axisLine={false} />
              <Tooltip
                cursor={{ fill: theme.grid, opacity: 0.5 }}
                content={({ active, payload }) => {
                  const d = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
                  return d ? (
                    <TooltipBox
                      title={d.label}
                      rows={[
                        { label: 'no período A', value: d.a, color: seriesA },
                        { label: 'no período B', value: d.b, color: seriesB },
                      ]}
                    />
                  ) : null;
                }}
              />
              <Bar dataKey="a" fill={seriesA} maxBarSize={12} radius={[0, 4, 4, 0]} isAnimationActive={false} />
              <Bar dataKey="b" fill={seriesB} maxBarSize={12} radius={[0, 4, 4, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="rounded-2xl bg-surface-2/60 p-4 text-center text-sm text-ink-faint">Nenhum registro nos dois períodos.</p>
      )}
    </ChartCard>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function DashboardPage() {
  const theme = useChartTheme();
  const events = useFilteredEvents();
  const all = useActiveEvents();
  const filter = useFilters((s) => s.filter);
  const setPanel = useUI((s) => s.setFilterPanelOpen);
  const words = useData((s) => s.words);
  const today = useToday();
  const active = countActiveFilters(filter);
  const media = countMedia(events);
  const days = new Set(events.map((e) => e.date).filter(Boolean)).size;
  const confirmedWords = words.filter((w) => !w.deletedAt && w.confirmation === 'confirmada').length;

  if (!all.length)
    return (
      <div className="pb-10">
        <PageHeader eyebrow="Universo" title="Painel" />
        <div className="px-4 sm:px-6 lg:px-10">
          <EmptyState kind="planet" title="Ainda não há memórias" description="Os gráficos aparecem conforme as memórias forem registradas." />
        </div>
      </div>
    );

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Universo"
        title="Painel"
        description="Os registros vistos de vários ângulos. Clique em barras, fatias, dias ou legendas para filtrar todo o aplicativo."
        actions={
          <Button icon={<SlidersHorizontal className="size-4" />} onClick={() => setPanel(true)}>
            Filtros{active ? ` · ${active}` : ''}
          </Button>
        }
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center gap-2">
          <ActiveFilterBar />
          <span className="text-[13px] text-ink-faint">
            {active ? `${pluralize(events.length, 'memória', 'memórias')} de ${all.length}` : pluralize(events.length, 'memória', 'memórias')}
          </span>
        </div>

        <p className="flex gap-2.5 rounded-2xl border border-sky/60 bg-sky/15 px-4 py-3 text-[13.5px] text-ink">
          <Info className="mt-0.5 size-4 shrink-0 text-sky-deep" />
          <span>
            Estes gráficos mostram <strong>quanto a família registrou</strong>, não a velocidade, a qualidade ou o ritmo do desenvolvimento. Meses com poucos registros podem ser
            meses com pouco tempo para escrever. Não há notas, pontuações nem comparações com outras crianças.
          </span>
        </p>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" aria-label="Resumo do recorte">
          <StatTile label="Memórias" value={fmt(events.length)} />
          <StatTile label="Primeiras vezes" value={fmt(events.filter((e) => e.isFirstTime).length)} />
          <StatTile label="Dias com registro" value={fmt(days)} />
          <StatTile
            label="Fotos, vídeos e áudios"
            value={fmt(media.photos + media.videos + media.audios)}
            note={`${media.photos} fotos · ${media.videos} vídeos · ${media.audios} áudios`}
          />
          <StatTile label="Palavras confirmadas" value={fmt(confirmedWords)} note="no dicionário, sem filtros" />
        </section>

        {events.length === 0 ? (
          <EmptyState kind="telescope" title="Nenhuma memória neste recorte" description="Ajuste ou limpe os filtros para ver os gráficos." />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <MonthlyBars events={events} theme={theme} />
            <CumulativeLines events={events} theme={theme} />
            <StackedAreas events={events} theme={theme} />
            <CategoryDonut events={events} theme={theme} />
            <CategoryTreemap events={events} theme={theme} />
            <AgeScatter events={events} theme={theme} />
            <AgeMonthBars events={events} theme={theme} />
            <PeopleBars events={events} theme={theme} />
            <div className="min-w-0 lg:col-span-2">
              <CalendarHeat events={events} theme={theme} today={today} />
            </div>
            <div className="min-w-0 lg:col-span-2">
              <WeeklySeries events={events} theme={theme} />
            </div>
          </div>
        )}
        <PeriodComparison theme={theme} today={today} />
      </div>
    </div>
  );
}
