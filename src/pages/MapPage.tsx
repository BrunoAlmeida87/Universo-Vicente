import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Globe2, ListFilter, MapPin, ShieldCheck, SlidersHorizontal, WifiOff } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { ActiveFilterBar } from '@/components/filters/FilterPanel';
import { EventCard } from '@/components/events/EventCard';
import MemoryMap from '@/features/map/MemoryMap';
import { namedWithoutCoords, placesFromEvents } from '@/features/map/places';
import { useActiveEvents, useFilteredEvents, useIsDark } from '@/hooks/useAppData';
import { useFilters } from '@/stores/filters';
import { useSettings } from '@/stores/settings';
import { confirmDialog, useUI } from '@/stores/ui';
import { countActiveFilters } from '@/lib/filters';
import { sortEvents } from '@/domain/events';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export default function MapPage() {
  const all = useActiveEvents();
  const events = useFilteredEvents();
  const filter = useFilters((s) => s.filter);
  const patch = useFilters((s) => s.patch);
  const setPanel = useUI((s) => s.setFilterPanelOpen);
  const consent = useSettings((s) => s.mapTilesConsent);
  const update = useSettings((s) => s.update);
  const dark = useIsDark();
  const online = useOnline();
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string; nonce: number } | null>(null);
  const places = useMemo(() => placesFromEvents(events), [events]);
  const allPlaces = useMemo(() => placesFromEvents(all), [all]);
  const noCoords = useMemo(() => namedWithoutCoords(events), [events]);
  const place = places.find((p) => p.id === selected) ?? null;
  const active = countActiveFilters(filter);
  const located = places.reduce((n, p) => n + p.events.length, 0);
  const useTiles = consent && online;

  useEffect(() => {
    if (selected && !place) setSelected(null);
  }, [selected, place]);

  const enableTiles = async () => {
    const ok = await confirmDialog({
      title: 'Ativar mapa com ruas?',
      description:
        'O navegador vai baixar imagens de mapa de tile.openstreetmap.org. O serviço recebe as regiões que você visualizar e o endereço IP do aparelho — nunca as memórias, nomes ou os pontos marcados. Você pode desativar a qualquer momento aqui ou em Configurações.',
      confirmLabel: 'Ativar ruas',
    });
    if (ok) await update({ mapTilesConsent: true });
  };
  const pick = (id: string) => {
    setSelected(id);
    setFocus({ id, nonce: Date.now() });
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Vicente"
        title="Mapa de memórias"
        description="Os lugares das memórias que têm coordenadas. Tudo fica neste aparelho."
        actions={
          <Button icon={<SlidersHorizontal className="size-4" />} onClick={() => setPanel(true)}>
            Filtros{active ? ` · ${active}` : ''}
          </Button>
        }
      />
      <div className="space-y-4 px-4 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center gap-2">
          <ActiveFilterBar />
          <span className="text-[13px] text-ink-faint">
            {pluralize(located, 'memória', 'memórias')} em {pluralize(places.length, 'lugar', 'lugares')}
            {active ? ` (de ${allPlaces.length} no total)` : ''}
          </span>
        </div>

        <Card className={cn('flex flex-wrap items-center gap-3 p-3 pl-4 text-[13px]', useTiles ? 'border-sky/60' : 'border-sage/60')}>
          {useTiles ? (
            <Globe2 className="size-4 shrink-0 text-ink-soft" />
          ) : consent && !online ? (
            <WifiOff className="size-4 shrink-0 text-ink-soft" />
          ) : (
            <ShieldCheck className="size-4 shrink-0 text-sage-deep" />
          )}
          <p className="min-w-0 flex-1 text-ink-soft">
            {useTiles ? (
              <>
                <strong className="font-semibold text-ink">Ruas do OpenStreetMap ativadas.</strong> O serviço recebe só as regiões visualizadas.
              </>
            ) : consent ? (
              <>
                <strong className="font-semibold text-ink">Sem conexão:</strong> mostrando o contorno offline.
              </>
            ) : (
              <>
                <strong className="font-semibold text-ink">Mapa offline.</strong> Contorno dos países embutido no aplicativo, sem nenhuma conexão externa.
              </>
            )}
          </p>
          {consent ? (
            <Button size="sm" variant="ghost" onClick={() => void update({ mapTilesConsent: false })}>
              Voltar ao modo offline
            </Button>
          ) : (
            <Button size="sm" variant="secondary" icon={<Globe2 className="size-4" />} onClick={() => void enableTiles()}>
              Ativar ruas
            </Button>
          )}
        </Card>

        {!all.some((e) => e.location?.latitude != null) && !all.some((e) => e.location?.name) ? (
          <EmptyState
            kind="map"
            title="Nenhum lugar registrado"
            description="Ao registrar uma memória, informe o local e, se quiser, as coordenadas (o botão “Usar minha localização” preenche na hora)."
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="relative h-[58vh] min-h-80 overflow-hidden rounded-card border border-line lg:h-[calc(100dvh-17rem)]" data-sensitive="media">
              <MemoryMap places={places} selectedId={selected} onSelect={pick} useTiles={useTiles} dark={dark} focus={focus} />
              {!places.length && (
                <div className="pointer-events-none absolute inset-x-0 top-4 z-[500] mx-auto w-fit rounded-full bg-surface px-4 py-2 text-[13px] text-ink-soft shadow-soft">
                  Nenhuma memória com coordenadas neste recorte.
                </div>
              )}
            </div>

            <Card className="flex max-h-[calc(100dvh-17rem)] min-h-80 flex-col overflow-hidden p-0">
              {place ? (
                <>
                  <div className="border-b border-line p-4">
                    <button type="button" onClick={() => setSelected(null)} className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-ink-faint hover:text-ink">
                      <ArrowLeft className="size-3.5" /> Todos os lugares
                    </button>
                    <h2 className="font-display text-2xl leading-tight text-ink" data-sensitive="text">
                      {place.name}
                    </h2>
                    <p className="text-[13px] text-ink-faint">{pluralize(place.events.length, 'memória', 'memórias')}</p>
                    {place.name !== 'Local sem nome' && (
                      <Button
                        className="mt-3"
                        size="sm"
                        icon={<ListFilter className="size-4" />}
                        onClick={() => patch({ locations: [place.name] })}
                        disabled={filter.locations.includes(place.name)}
                      >
                        {filter.locations.includes(place.name) ? 'Filtro aplicado' : 'Filtrar tudo por este local'}
                      </Button>
                    )}
                  </div>
                  <div className="flex-1 divide-y divide-line overflow-y-auto">
                    {sortEvents(place.events).map((e) => (
                      <EventCard key={e.id} event={e} variant="compact" className="rounded-none px-4" />
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <h2 className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">Lugares</h2>
                  <ul className="flex-1 overflow-y-auto" aria-label="Lugares com memórias">
                    {places.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => pick(p.id)}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2 focus-visible:bg-surface-2"
                        >
                          <MapPin className="size-4 shrink-0 text-ink-faint" />
                          <span className="min-w-0 flex-1 truncate text-[14px] text-ink" data-sensitive="text">
                            {p.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-ink-soft">{p.events.length}</span>
                        </button>
                      </li>
                    ))}
                    {!places.length && <li className="px-4 py-6 text-center text-[13px] text-ink-faint">Nenhum lugar com coordenadas neste recorte.</li>}
                  </ul>
                  {noCoords.length > 0 && (
                    <div className="border-t border-line px-4 py-3">
                      <p className="text-xs font-semibold text-ink-faint">Locais sem coordenadas (fora do mapa)</p>
                      <p className="mt-1 text-[13px] text-ink-soft" data-sensitive="text">
                        {noCoords.map((n) => `${n.name} (${n.count})`).join(' · ')}
                      </p>
                      <p className="mt-1 text-[11.5px] text-ink-faint">Edite a memória e preencha latitude e longitude para ela aparecer no mapa.</p>
                    </div>
                  )}
                </>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
