import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { ActiveFilterBar } from '@/components/filters/FilterPanel';
import { EventCard } from '@/components/events/EventCard';
import { ChartCard, Legend } from '@/features/dashboard/ChartCard';
import { useElementWidth } from '@/features/timeline/useTimeZoom';
import { useCategorySlots, useChartTheme } from '@/features/dashboard/chartTheme';
import { useActiveEvents, useBirthDate, useCategoryMap, useFilteredEvents, useToday } from '@/hooks/useAppData';
import { useFilters } from '@/stores/filters';
import { useUI } from '@/stores/ui';
import { HEAT_BUCKETS, heatBucket, isoOf, pixelYear } from '@/lib/pixels';
import { capitalize, formatLongDate, formatShortDate, MONTHS_PT, MONTHS_SHORT_PT } from '@/lib/dates';
import { countActiveFilters } from '@/lib/filters';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';

type Mode = 'categoria' | 'quantidade' | 'primeiras';

export default function PixelsPage() {
  const all = useActiveEvents();
  const events = useFilteredEvents();
  const birthDate = useBirthDate();
  const today = useToday();
  const cats = useCategoryMap();
  const theme = useChartTheme();
  const slots = useCategorySlots(theme);
  const filter = useFilters((s) => s.filter);
  const setPanel = useUI((s) => s.setFilterPanelOpen);
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>('categoria');
  const [selected, setSelected] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const gridWidth = useElementWidth(gridRef);
  const vertical = gridWidth > 0 && gridWidth < 620;
  const thisYear = Number(today.slice(0, 4));
  const firstYear = Math.min(birthDate ? Number(birthDate.slice(0, 4)) : thisYear, ...all.filter((e) => e.date).map((e) => Number(e.date!.slice(0, 4))));
  const yearParam = Number(params.get('ano'));
  const year = yearParam >= firstYear && yearParam <= thisYear ? yearParam : thisYear;
  const setYear = (y: number) => {
    setSelected(null);
    setParams((p) => (y === thisYear ? p.delete('ano') : p.set('ano', String(y)), p), { replace: true });
  };
  const data = useMemo(() => pixelYear(events, year), [events, year]);
  const active = countActiveFilters(filter);
  const sel = selected ? data.days.get(selected) : null;
  const yearStart = birthDate && birthDate.slice(0, 4) === String(year) ? birthDate : `${year}-01-01`;
  const yearEnd = year === thisYear ? today : `${year}-12-31`;
  const coverableDays = Math.max(0, Math.round((Date.parse(yearEnd) - Date.parse(yearStart)) / 86400000) + 1);
  const busiest = [...data.months].sort((a, b) => b.daysWithRecords - a.daysWithRecords)[0];

  const colorFor = (iso: string) => {
    const d = data.days.get(iso);
    if (!d) return null;
    if (mode === 'quantidade') return theme.heat[heatBucket(d.events.length)];
    if (mode === 'primeiras') return d.hasFirst ? theme.series[3] : theme.heat[0];
    return slots.colorOf(d.dominantCategory ?? 'sem-categoria');
  };
  const labelFor = (iso: string) => {
    const d = data.days.get(iso);
    const base = capitalize(formatLongDate(iso));
    if (!d) return `${base}: sem registro`;
    const cat = cats.get(d.dominantCategory ?? '')?.label ?? 'Sem categoria';
    return `${base}: ${pluralize(d.events.length, 'memória', 'memórias')}${d.hasFirst ? ', com primeira vez' : ''} · ${cat}`;
  };

  const cell = (mi: number, di: number) => {
    const iso = isoOf(year, mi + 1, di + 1);
    if (!iso) return <span key={`${mi}-${di}`} role="gridcell" aria-hidden />;
    const outside = iso > today || (birthDate !== null && iso < birthDate);
    const color = colorFor(iso);
    if (!color)
      return (
        <span
          key={`${mi}-${di}`}
          role="gridcell"
          title={outside ? undefined : labelFor(iso)}
          className={cn('aspect-square rounded-[3px]', outside && 'opacity-35')}
          style={{ backgroundColor: outside ? 'transparent' : theme.empty, border: outside ? `1px dashed ${theme.grid}` : undefined }}
        />
      );
    return (
      <span key={`${mi}-${di}`} role="gridcell" className="relative aspect-square">
        <button
          type="button"
          onClick={() => setSelected(iso === selected ? null : iso)}
          aria-label={labelFor(iso)}
          aria-pressed={iso === selected}
          title={labelFor(iso)}
          className={cn(
            'absolute inset-0 rounded-[3px] transition hover:scale-125 focus-visible:z-10',
            iso === selected && 'z-10 scale-125 ring-2 ring-ink ring-offset-1 ring-offset-surface',
          )}
          style={{ backgroundColor: color }}
        />
      </span>
    );
  };

  const legend =
    mode === 'categoria' ? (
      <Legend items={[...slots.named.map((c) => ({ id: c.id, label: c.label, color: slots.colorOf(c.id) })), { id: 'outras', label: 'Outras', color: theme.other }]} />
    ) : mode === 'quantidade' ? (
      <Legend items={HEAT_BUCKETS.map((b, i) => ({ id: b.label, label: `${b.label} ${b.min === 1 ? 'memória' : 'memórias'}`, color: theme.heat[i] }))} />
    ) : (
      <Legend
        items={[
          { id: 'f', label: 'Dia com primeira vez', color: theme.series[3] },
          { id: 'o', label: 'Outros registros', color: theme.heat[0] },
        ]}
      />
    );

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Viagens no tempo"
        title="Meu ano em pixels"
        description="Um quadradinho para cada dia do ano. A cor mostra o que foi registrado — dias vazios são só dias sem anotação."
        actions={
          <Button icon={<SlidersHorizontal className="size-4" />} onClick={() => setPanel(true)}>
            Filtros{active ? ` · ${active}` : ''}
          </Button>
        }
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" aria-label="Ano anterior" disabled={year <= firstYear} onClick={() => setYear(year - 1)} icon={<ChevronLeft className="size-4" />} />
            <span className="min-w-20 text-center font-display text-3xl text-ink">{year}</span>
            <Button variant="ghost" size="sm" aria-label="Ano seguinte" disabled={year >= thisYear} onClick={() => setYear(year + 1)} icon={<ChevronRight className="size-4" />} />
          </div>
          <Segmented<Mode>
            ariaLabel="Colorir por"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'categoria', label: 'Categoria' },
              { value: 'quantidade', label: 'Quantidade' },
              { value: 'primeiras', label: 'Primeiras vezes' },
            ]}
          />
        </div>
        <ActiveFilterBar />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Dias com registro', `${data.daysWithRecords}`, coverableDays ? `de ${coverableDays} dias possíveis` : ''],
            ['Memórias no ano', `${[...data.days.values()].reduce((n, d) => n + d.events.length, 0) + data.withoutDay}`, data.withoutDay ? `${data.withoutDay} sem dia exato` : ''],
            [
              'Maior sequência',
              data.longestStreak.length ? pluralize(data.longestStreak.length, 'dia', 'dias') : '—',
              data.longestStreak.length > 1
                ? `${formatShortDate(data.longestStreak.from!, false)} a ${formatShortDate(data.longestStreak.to!, false)}`
                : data.longestStreak.length === 1
                  ? 'nenhum par de dias seguidos'
                  : 'seguidos com registro',
            ],
            [
              'Mês com mais dias anotados',
              busiest?.daysWithRecords ? capitalize(MONTHS_PT[busiest.month - 1]) : '—',
              busiest?.daysWithRecords ? pluralize(busiest.daysWithRecords, 'dia', 'dias') : '',
            ],
          ].map(([l, v, h]) => (
            <Card key={l} className="p-4">
              <p className="text-[11.5px] font-semibold text-ink-faint">{l}</p>
              <p className="mt-0.5 text-2xl font-semibold text-ink">{v}</p>
              {h && <p className="text-[12px] text-ink-faint">{h}</p>}
            </Card>
          ))}
        </div>

        {!all.length ? (
          <EmptyState kind="planet" title="Ainda não há memórias" description="Cada memória registrada acende o quadradinho do seu dia." />
        ) : (
          <ChartCard
            title={`${year} em pixels`}
            description={
              vertical ? 'Colunas são meses, linhas são dias. Toque num dia para ver as memórias.' : 'Linhas são meses, colunas são dias. Toque num dia para ver as memórias.'
            }
            theme={theme}
            legend={
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {legend}
                <span className="flex items-center gap-1.5 text-[12.5px] text-ink-soft">
                  <span className="size-3 rounded-[3px] border border-line" style={{ backgroundColor: theme.empty }} aria-hidden /> Sem registro
                </span>
              </div>
            }
            table={{
              columns: ['Mês', 'Dias com registro', 'Memórias', 'Primeiras vezes'],
              rows: data.months.map((m) => [capitalize(MONTHS_PT[m.month - 1]), m.daysWithRecords, m.records, m.firsts]),
            }}
          >
            <div ref={gridRef}>
              {vertical ? (
                <div className="grid gap-[3px]" style={{ gridTemplateColumns: '1.6rem repeat(12, minmax(0, 1fr))' }} role="grid" aria-label={`Dias de ${year}`}>
                  <div role="row" className="contents">
                    <span />
                    {MONTHS_SHORT_PT.map((m) => (
                      <span key={m} role="columnheader" className="text-center text-[10.5px] font-semibold text-ink-faint capitalize">
                        {m}
                      </span>
                    ))}
                  </div>
                  {Array.from({ length: 31 }, (_, di) => (
                    <div key={di} role="row" className="contents">
                      <span role="rowheader" className="self-center text-right pr-1 text-[10px] text-ink-faint tabular-nums">
                        {di + 1}
                      </span>
                      {Array.from({ length: 12 }, (_, mi) => cell(mi, di))}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid gap-[3px]" style={{ gridTemplateColumns: '2.4rem repeat(31, minmax(0, 1fr))' }} role="grid" aria-label={`Dias de ${year}`}>
                  <div role="row" className="contents">
                    <span />
                    {Array.from({ length: 31 }, (_, i) => (
                      <span key={i} role="columnheader" className="text-center text-[10px] text-ink-faint tabular-nums">
                        {i + 1}
                      </span>
                    ))}
                  </div>
                  {Array.from({ length: 12 }, (_, mi) => (
                    <div key={mi} role="row" className="contents">
                      <span role="rowheader" className="self-center pr-1 text-[11px] font-semibold text-ink-faint capitalize">
                        {MONTHS_SHORT_PT[mi]}
                      </span>
                      {Array.from({ length: 31 }, (_, di) => cell(mi, di))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </ChartCard>
        )}

        {sel && (
          <Card className="p-4 sm:p-5">
            <h2 className="mb-2 font-display text-xl text-ink">{capitalize(formatLongDate(sel.date))}</h2>
            <div className="divide-y divide-line rounded-2xl border border-line">
              {sel.events.map((e) => (
                <EventCard key={e.id} event={e} variant="compact" className="rounded-none" />
              ))}
            </div>
          </Card>
        )}
        <p className="text-xs text-ink-faint">Os quadradinhos mostram em que dias algo foi anotado. Mais cor não significa mais desenvolvimento — significa mais registro.</p>
      </div>
    </div>
  );
}
