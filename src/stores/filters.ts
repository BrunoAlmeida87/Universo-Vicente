import { create } from 'zustand';
import { coerceFilter, emptyFilter, type FilterState } from '@/lib/filters';
import { getActiveAdapter, hasActiveAdapter } from '@/services/repository';
import type { StorageAdapter } from '@/services/storage/types';

interface FilterStore {
  filter: FilterState;
  setFilter: (f: FilterState) => void;
  patch: (p: Partial<FilterState>) => void;
  clear: () => void;
  load: () => Promise<void>;
}

let saveTimer: number | undefined;
/** Gravação pendente, sempre ligada ao espaço em que o filtro foi alterado. */
let pending: { filter: FilterState; adapter: StorageAdapter } | null = null;

function writeNow() {
  window.clearTimeout(saveTimer);
  const job = pending;
  pending = null;
  if (job && hasActiveAdapter() && getActiveAdapter() === job.adapter) void job.adapter.putMeta('filter', job.filter).catch(() => undefined);
}

/** Cliques gravam na hora; a digitação na busca é agrupada em 250 ms. */
function persistLater(filter: FilterState, debounce = false) {
  if (!hasActiveAdapter()) return;
  pending = { filter, adapter: getActiveAdapter() };
  window.clearTimeout(saveTimer);
  if (debounce) saveTimer = window.setTimeout(writeNow, 250);
  else writeNow();
}

// Grava imediatamente se a página for ocultada ou fechada antes do intervalo.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', writeNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') writeNow();
  });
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
      persistLater(
        filter,
        Object.keys(p).every((k) => k === 'text'),
      );
      return { filter };
    }),
  clear: () => {
    const filter = emptyFilter();
    set({ filter });
    persistLater(filter);
  },
  load: async () => {
    pending = null;
    window.clearTimeout(saveTimer);
    if (!hasActiveAdapter()) return;
    const stored = await getActiveAdapter().getMeta('filter');
    set({ filter: coerceFilter(stored) });
  },
}));
