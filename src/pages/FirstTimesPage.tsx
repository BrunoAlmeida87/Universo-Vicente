import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { SlidersHorizontal, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { ActiveFilterBar } from '@/components/filters/FilterPanel';
import { EventCard, CategoryBadge } from '@/components/events/EventCard';
import { useBirthDate, useCategoryMap, useFilteredEvents, useActiveEvents } from '@/hooks/useAppData';
import { useFilters } from '@/stores/filters';
import { useUI } from '@/stores/ui';
import { ageAt, ageBands } from '@/lib/age';
import { countActiveFilters } from '@/lib/filters';
import { sortEvents, primaryCategoryOf } from '@/domain/events';
import { pluralize } from '@/lib/text';
import type { MemoryEvent } from '@/domain/schema';

type Mode = 'idade' | 'categoria' | 'ano';

export default function FirstTimesPage() {
  const filtered = useFilteredEvents();
  const all = useActiveEvents();
  const birthDate = useBirthDate();
  const cats = useCategoryMap();
  const filter = useFilters((s) => s.filter);
  const setPanel = useUI((s) => s.setFilterPanelOpen);
  const [params, setParams] = useSearchParams();
  const mode: Mode = params.get('por') === 'categoria' ? 'categoria' : params.get('por') === 'ano' || !birthDate ? 'ano' : 'idade';
  const setMode = (m: Mode) => setParams((p) => (m === 'idade' ? p.delete('por') : p.set('por', m), p), { replace: true });
  const firsts = useMemo(() => sortEvents(filtered.filter((e) => e.isFirstTime)), [filtered]);
  const totalFirsts = all.filter((e) => e.isFirstTime).length;
  const active = countActiveFilters(filter);

  const groups = useMemo(() => {
    const out: Array<{ id: string; title: string; subtitle?: string; events: MemoryEvent[]; color?: string }> = [];
    if (mode === 'categoria') {
      const map = new Map<string, MemoryEvent[]>();
      for (const e of firsts) {
        const c = primaryCategoryOf(e, cats);
        map.set(c.id, [...(map.get(c.id) ?? []), e]);
      }
      for (const [id, list] of [...map.entries()].sort((x, y) => y[1].length - x[1].length))
        out.push({ id, title: cats.get(id)?.label ?? 'Sem categoria', events: list, color: cats.get(id)?.color });
    } else if (mode === 'idade' && birthDate) {
      const max = Math.max(0, ...firsts.filter((e) => e.date).map((e) => ageAt(birthDate, e.date!).totalMonths));
      for (const band of ageBands(max)) {
        const list = firsts.filter((e) => {
          if (!e.date) return false;
          const a = ageAt(birthDate, e.date);
          return !a.beforeBirth && a.totalMonths >= band.fromMonths && a.totalMonths < band.toMonths;
        });
        if (list.length) out.push({ id: band.id, title: band.label, subtitle: band.title, events: list });
      }
      const undated = firsts.filter((e) => !e.date || ageAt(birthDate, e.date).beforeBirth);
      if (undated.length) out.push({ id: 'sem-data', title: 'Sem data', events: undated });
    } else {
      const map = new Map<string, MemoryEvent[]>();
      for (const e of firsts) {
        const k = e.date ? e.date.slice(0, 4) : 'Sem data';
        map.set(k, [...(map.get(k) ?? []), e]);
      }
      for (const [k, list] of map) out.push({ id: k, title: k, events: list });
    }
    return out;
  }, [firsts, mode, birthDate, cats]);

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Vicente"
        title="Primeiras vezes"
        description="Os acontecimentos que a família marcou como primeira vez — reunidos por idade, categoria ou ano."
        actions={
          <Button icon={<SlidersHorizontal className="size-4" />} onClick={() => setPanel(true)}>
            Filtros{active ? ` · ${active}` : ''}
          </Button>
        }
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ActiveFilterBar />
            <span className="text-[13px] text-ink-faint">
              {active ? `${pluralize(firsts.length, 'primeira vez', 'primeiras vezes')} de ${totalFirsts}` : pluralize(firsts.length, 'primeira vez', 'primeiras vezes')}
            </span>
          </div>
          <Segmented<Mode>
            ariaLabel="Agrupar por"
            value={mode}
            onChange={setMode}
            options={[...(birthDate ? [{ value: 'idade' as Mode, label: 'Por idade' }] : []), { value: 'categoria', label: 'Por categoria' }, { value: 'ano', label: 'Por ano' }]}
          />
        </div>
        {!totalFirsts ? (
          <EmptyState kind="planet" title="Nenhuma primeira vez marcada" description="Ao registrar uma memória, ative “É uma primeira vez” para ela aparecer aqui." />
        ) : !firsts.length ? (
          <EmptyState kind="telescope" title="Nenhuma primeira vez neste recorte" description="Ajuste ou limpe os filtros." />
        ) : (
          groups.map((g) => (
            <section key={g.id} aria-labelledby={`ft-${g.id}`}>
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 id={`ft-${g.id}`} className="flex items-center gap-2 font-display text-2xl text-ink">
                  {mode === 'categoria' && cats.get(g.id) ? <CategoryBadge category={cats.get(g.id)!} /> : <Sparkles className="size-5 text-gold-ink" aria-hidden />}
                  {mode !== 'categoria' && g.title}
                </h2>
                {g.subtitle && <span className="text-[13px] text-ink-faint">{g.subtitle}</span>}
                <span className="text-[13px] text-ink-faint">· {g.events.length}</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {g.events.map((e) => (
                  <EventCard key={e.id} event={e} variant="tile" />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
