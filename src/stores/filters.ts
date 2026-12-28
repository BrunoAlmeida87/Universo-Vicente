import { create } from 'zustand';
import { coerceFilter, emptyFilter, type FilterState } from '@/lib/filters';
import { getActiveAdapter, hasActiveAdapter } from '@/services/repository';

interface FilterStore {
  filter: FilterState;
  setFilter: (f: FilterState) => void;
  patch: (p: Partial<FilterState>) => void;
  clear: () => void;
  load: () => Promise<void>;
}

let saveTimer: number | undefined;

function persistLater(filter: FilterState) {
  if (!hasActiveAdapter()) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    if (hasActiveAdapter())
      void getActiveAdapter()
        .putMeta('filter', filter)
        .catch(() => undefined);
  }, 600);
}

/** Filtro global compartilhado por todas as visualizações. */
export const useFilters = create<FilterStore>()((set) => ({
  filter: emptyFilter(),
  setFilter: (filter) => {
    set({ filter });
    persistLater(filter);
  },
  patch: (p) =>
    set((s) => {
      const filter = { ...s.filter, ...p };
      persistLater(filter);
      return { filter };
    }),
  clear: () => {
    const filter = emptyFilter();
    set({ filter });
    persistLater(filter);
  },
  load: async () => {
    if (!hasActiveAdapter()) return;
    const stored = await getActiveAdapter().getMeta('filter');
    set({ filter: coerceFilter(stored) });
  },
}));
