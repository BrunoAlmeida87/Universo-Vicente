import { useEffect, useMemo, useState } from 'react';
import { useData } from '@/stores/data';
import { useFilters } from '@/stores/filters';
import { useUI } from '@/stores/ui';
import { applyFilter, buildSearchIndex, computeFacets, type FilterContext } from '@/lib/filters';
import { categoryMap, sortEvents } from '@/domain/events';
import { todayISO } from '@/lib/dates';
import type { Category, MemoryEvent, Person } from '@/domain/schema';

/** Data de hoje (local), atualizada automaticamente na virada do dia. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayISO());
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = todayISO();
      setToday((prev) => (prev === t ? prev : t));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);
  return today;
}

/** Relógio que atualiza a cada `ms` (para idade "em tempo real"). */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

export function useActiveEvents(): MemoryEvent[] {
  const events = useData((s) => s.events);
  return useMemo(
    () =>
      sortEvents(
        events.filter((e) => !e.deletedAt),
        'asc',
      ),
    [events],
  );
}

export function useCategories(includeHidden = false): Category[] {
  const categories = useData((s) => s.categories);
  return useMemo(() => [...categories].filter((c) => includeHidden || !c.hidden).sort((a, b) => a.order - b.order), [categories, includeHidden]);
}

export function useCategoryMap(): Map<string, Category> {
  const categories = useData((s) => s.categories);
  return useMemo(() => categoryMap(categories), [categories]);
}

export function useActivePeople(): Person[] {
  const people = useData((s) => s.people);
  return useMemo(() => people.filter((p) => !p.deletedAt).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR')), [people]);
}

export function usePeopleMap(): Map<string, Person> {
  const people = useData((s) => s.people);
  return useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
}

export function useFilterContext(): FilterContext {
  const events = useActiveEvents();
  const people = useData((s) => s.people);
  const categories = useData((s) => s.categories);
  const birthDate = useData((s) => s.profile.birthDate);
  const searchIndex = useMemo(() => buildSearchIndex(events, people, categories), [events, people, categories]);
  return useMemo(() => ({ birthDate, searchIndex }), [birthDate, searchIndex]);
}

/** Acontecimentos após aplicar o filtro global (compartilhado por todas as visualizações). */
export function useFilteredEvents(): MemoryEvent[] {
  const events = useActiveEvents();
  const filter = useFilters((s) => s.filter);
  const ctx = useFilterContext();
  return useMemo(() => applyFilter(events, filter, ctx), [events, filter, ctx]);
}

export function useFacets() {
  const events = useActiveEvents();
  const filter = useFilters((s) => s.filter);
  const ctx = useFilterContext();
  const categories = useCategories(true);
  const people = useActivePeople();
  return useMemo(() => computeFacets(events, filter, ctx, { categories, people }), [events, filter, ctx, categories, people]);
}

export function useBirthDate(): string | null {
  return useData((s) => s.profile.birthDate);
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    onChange();
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export function useIsDesktop() {
  return useMediaQuery('(min-width: 1024px)');
}

/** Preferência efetiva de movimento: a escolha feita no app tem prioridade sobre a do sistema. */
export function useReducedMotion(): boolean {
  const pref = useMediaQuery('(prefers-reduced-motion: reduce)');
  const motion = useUI((s) => s.motion);
  return motion === 'reduce' || (motion === 'system' && pref);
}

/** Tema efetivo (escolha do app ou do sistema). */
export function useIsDark(): boolean {
  const theme = useUI((s) => s.theme);
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  return theme === 'dark' || (theme === 'system' && prefersDark);
}
