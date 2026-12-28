import { lazy, Suspense } from 'react';
import { Navigate, NavLink, useParams } from 'react-router';
import { SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActiveFilterBar } from '@/components/filters/FilterPanel';
import { TIMELINE_MODES } from '@/components/layout/nav';
import { Button, Spinner } from '@/components/ui/primitives';
import { useFilteredEvents, useActiveEvents } from '@/hooks/useAppData';
import { useUI } from '@/stores/ui';
import { useFilters } from '@/stores/filters';
import { countActiveFilters } from '@/lib/filters';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';

const VIEWS = {
  vertical: lazy(() => import('@/features/timeline/VerticalTimeline')),
  horizontal: lazy(() => import('@/features/timeline/HorizontalTimeline')),
  categorias: lazy(() => import('@/features/timeline/SwimlaneTimeline')),
  calendario: lazy(() => import('@/features/timeline/CalendarView')),
  arvore: lazy(() => import('@/features/timeline/AchievementTree')),
  constelacao: lazy(() => import('@/features/timeline/ConstellationView')),
  livro: lazy(() => import('@/features/timeline/MemoryBook')),
  galeria: lazy(() => import('@/features/timeline/GalleryView')),
} as const;

type ModeId = keyof typeof VIEWS;

export default function ExplorePage() {
  const { mode = 'vertical' } = useParams();
  const events = useFilteredEvents();
  const all = useActiveEvents();
  const filter = useFilters((s) => s.filter);
  const setPanel = useUI((s) => s.setFilterPanelOpen);
  const panelOpen = useUI((s) => s.filterPanelOpen);
  if (!(mode in VIEWS)) return <Navigate to="/explorar/vertical" replace />;
  const View = VIEWS[mode as ModeId];
  const meta = TIMELINE_MODES.find((m) => m.id === mode)!;
  const active = countActiveFilters(filter);

  return (
    <div>
      <PageHeader
        eyebrow="Linhas do tempo"
        title={meta.id === 'vertical' ? 'Linha do tempo' : meta.id === 'horizontal' ? 'Linha do tempo horizontal' : meta.label}
        description={meta.description}
        actions={
          <Button variant={active ? 'primary' : 'secondary'} icon={<SlidersHorizontal className="size-4" />} onClick={() => setPanel(!panelOpen)}>
            Filtros{active ? ` · ${active}` : ''}
          </Button>
        }
      >
        <nav aria-label="Modos de visualização" className="-mx-4 mt-5 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:px-0" data-no-print>
          <div className="inline-flex gap-1 rounded-full border border-line bg-surface p-1 shadow-soft">
            {TIMELINE_MODES.map((m) => {
              const Icon = m.icon;
              return (
                <NavLink
                  key={m.id}
                  to={m.to}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap transition',
                      isActive ? 'bg-accent text-accent-ink shadow-soft' : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
                    )
                  }
                >
                  <Icon className="size-4" />
                  {m.label}
                </NavLink>
              );
            })}
          </div>
        </nav>
        <div className="mt-3 flex flex-wrap items-center gap-2" data-no-print>
          <p className="text-sm text-ink-faint">
            {active ? `${pluralize(events.length, 'memória', 'memórias')} de ${all.length}` : pluralize(events.length, 'memória', 'memórias')}
          </p>
          <ActiveFilterBar />
        </div>
      </PageHeader>
      <Suspense
        fallback={
          <div className="flex justify-center py-24">
            <Spinner />
          </div>
        }
      >
        <View events={events} />
      </Suspense>
    </div>
  );
}
