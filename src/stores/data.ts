import { create } from 'zustand';
import {
  COLLECTIONS,
  type Category,
  type CollectionName,
  type CollectionTypes,
  type Dataset,
  type GrowthMeasurement,
  type HistoryEntry,
  type Letter,
  type MemoryEvent,
  type Person,
  type Profile,
  type SavedFilter,
  type SkillLink,
  type Story,
  type Word,
} from '@/domain/schema';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { defaultProfile, getActiveAdapter, hasActiveAdapter } from '@/services/repository';
import { newEventId, newId, nowISO } from '@/lib/ids';
import { toast } from './ui';

export interface DataState {
  loaded: boolean;
  isDemo: boolean;
  revision: number;
  profile: Profile;
  categories: Category[];
  people: Person[];
  events: MemoryEvent[];
  words: Word[];
  growth: GrowthMeasurement[];
  letters: Letter[];
  stories: Story[];
  skillLinks: SkillLink[];
  savedFilters: SavedFilter[];

  hydrate: (dataset: Dataset, isDemo: boolean) => void;
  reset: () => void;
  upsert: <K extends CollectionName>(collection: K, item: CollectionTypes[K]) => Promise<void>;
  upsertMany: <K extends CollectionName>(collection: K, items: CollectionTypes[K][]) => Promise<void>;
  removeHard: (collection: CollectionName, id: string) => Promise<void>;
  saveProfile: (patch: Partial<Profile>) => Promise<void>;

  saveEvent: (event: MemoryEvent, note?: string) => Promise<MemoryEvent>;
  softDelete: (collection: 'events' | 'words' | 'growth' | 'letters' | 'stories' | 'people', id: string) => Promise<void>;
  restore: (collection: 'events' | 'words' | 'growth' | 'letters' | 'stories' | 'people', id: string) => Promise<void>;
  duplicateEvent: (id: string) => Promise<MemoryEvent | null>;
  toggleFavorite: (id: string) => Promise<void>;
}

type SoftCollection = 'events' | 'words' | 'growth' | 'letters' | 'stories' | 'people';

const initialData = () => ({
  loaded: false,
  isDemo: false,
  revision: 0,
  profile: defaultProfile(),
  categories: DEFAULT_CATEGORIES,
  people: [] as Person[],
  events: [] as MemoryEvent[],
  words: [] as Word[],
  growth: [] as GrowthMeasurement[],
  letters: [] as Letter[],
  stories: [] as Story[],
  skillLinks: [] as SkillLink[],
  savedFilters: [] as SavedFilter[],
});

async function persist(task: () => Promise<void>, failMessage = 'Não foi possível salvar no dispositivo.') {
  if (!hasActiveAdapter()) return;
  try {
    await task();
  } catch (err) {
    console.error(err);
    toast({ kind: 'error', title: failMessage, description: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

const TRACKED_FIELDS: Array<keyof MemoryEvent> = [
  'date',
  'datePrecision',
  'dateEnd',
  'title',
  'shortDescription',
  'description',
  'categories',
  'primaryCategory',
  'subcategories',
  'tags',
  'people',
  'location',
  'importance',
  'isFirstTime',
  'isFavorite',
  'achievementPhrase',
  'media',
  'relatedEvents',
  'parentNotes',
  'developmentNotes',
  'originalReport',
  'source',
  'sourceType',
  'recordedBy',
  'comments',
];

export function changedFields(prev: MemoryEvent | undefined, next: MemoryEvent): string[] {
  if (!prev) return [];
  return TRACKED_FIELDS.filter((f) => JSON.stringify(prev[f]) !== JSON.stringify(next[f])) as string[];
}

function withHistory(event: MemoryEvent, entry: Omit<HistoryEntry, 'at'>): MemoryEvent {
  const history = [...event.history, { ...entry, at: nowISO() }].slice(-60);
  return { ...event, history };
}

export const useData = create<DataState>()((set, get) => ({
  ...initialData(),

  hydrate: (dataset, isDemo) =>
    set({
      loaded: true,
      isDemo,
      revision: get().revision + 1,
      profile: dataset.profile ?? defaultProfile(),
      categories: dataset.categories.length ? [...dataset.categories].sort((a, b) => a.order - b.order) : DEFAULT_CATEGORIES,
      people: dataset.people,
      events: dataset.events,
      words: dataset.words,
      growth: dataset.growth,
      letters: dataset.letters,
      stories: dataset.stories,
      skillLinks: dataset.skillLinks,
      savedFilters: dataset.savedFilters,
    }),

  reset: () => set({ ...initialData(), revision: get().revision + 1 }),

  upsert: async (collection, item) => {
    const list = get()[collection] as Array<{ id: string }>;
    const idx = list.findIndex((x) => x.id === item.id);
    const next = idx >= 0 ? list.map((x, i) => (i === idx ? item : x)) : [...list, item];
    set({ [collection]: collection === 'categories' ? (next as Category[]).sort((a, b) => a.order - b.order) : next } as Partial<DataState>);
    await persist(() => getActiveAdapter().put(collection, item));
  },

  upsertMany: async (collection, items) => {
    const map = new Map((get()[collection] as Array<{ id: string }>).map((x) => [x.id, x]));
    for (const item of items) map.set(item.id, item);
    let next = [...map.values()];
    if (collection === 'categories') next = (next as Category[]).sort((a, b) => a.order - b.order);
    set({ [collection]: next } as Partial<DataState>);
    await persist(() => getActiveAdapter().putMany(collection, items));
  },

  removeHard: async (collection, id) => {
    const list = get()[collection] as Array<{ id: string }>;
    set({ [collection]: list.filter((x) => x.id !== id) } as Partial<DataState>);
    await persist(() => getActiveAdapter().remove(collection, id));
  },

  saveProfile: async (patch) => {
    const profile = { ...get().profile, ...patch, updatedAt: nowISO() };
    set({ profile });
    await persist(() => getActiveAdapter().putProfile(profile));
  },

  saveEvent: async (input, note) => {
    const prev = get().events.find((e) => e.id === input.id);
    const now = nowISO();
    let event: MemoryEvent = {
      ...input,
      id: input.id || newEventId(input.date),
      primaryCategory: input.primaryCategory && input.categories.includes(input.primaryCategory) ? input.primaryCategory : (input.categories[0] ?? null),
      createdAt: input.createdAt ?? now,
      updatedAt: now,
    };
    if (event.datePrecision !== 'range') event.dateEnd = null;
    event = prev
      ? withHistory(event, { action: 'updated', fields: changedFields(prev, event), note: note ?? null })
      : withHistory(event, { action: 'created', fields: [], note: note ?? null });
    await get().upsert('events', event);
    // Palavras registradas a partir desta memória acompanham a correção da data.
    if (prev && prev.date !== event.date) {
      const linked = get().words.filter((w) => w.eventId === event.id && w.recordedDate === prev.date);
      if (linked.length)
        await get().upsertMany(
          'words',
          linked.map((w) => ({ ...w, recordedDate: event.date, updatedAt: now })),
        );
    }
    return event;
  },

  softDelete: async (collection, id) => {
    const item = (get()[collection] as Array<{ id: string; deletedAt: string | null }>).find((x) => x.id === id);
    if (!item) return;
    let next = { ...item, deletedAt: nowISO() };
    if (collection === 'events') next = withHistory(next as unknown as MemoryEvent, { action: 'deleted', fields: [], note: null }) as unknown as typeof next;
    await get().upsert(collection as SoftCollection, next as never);
  },

  restore: async (collection, id) => {
    const item = (get()[collection] as Array<{ id: string; deletedAt: string | null }>).find((x) => x.id === id);
    if (!item) return;
    let next = { ...item, deletedAt: null };
    if (collection === 'events') next = withHistory(next as unknown as MemoryEvent, { action: 'restored', fields: [], note: null }) as unknown as typeof next;
    await get().upsert(collection as SoftCollection, next as never);
  },

  duplicateEvent: async (id) => {
    const source = get().events.find((e) => e.id === id);
    if (!source) return null;
    const now = nowISO();
    const copy: MemoryEvent = {
      ...structuredClone(source),
      id: newEventId(source.date),
      title: `${source.title} (cópia)`,
      isDemo: false,
      // Mídias são compartilhadas por referência ao mesmo arquivo; a cópia ganha ids novos de referência.
      media: source.media.map((m) => ({ ...m, id: newId('media') })),
      comments: [],
      history: [{ at: now, action: 'duplicated', fields: [], note: `Cópia de ${source.id}` }],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await get().upsert('events', copy);
    return copy;
  },

  toggleFavorite: async (id) => {
    const ev = get().events.find((e) => e.id === id);
    if (!ev) return;
    await get().saveEvent({ ...ev, isFavorite: !ev.isFavorite });
  },
}));

/** Snapshot completo do estado como dataset exportável. */
export function currentDataset(): Dataset {
  const s = useData.getState();
  const out: Record<string, unknown> = {
    format: 'universo-vicente',
    schemaVersion: 1,
    exportedAt: nowISO(),
    isDemo: s.isDemo,
    profile: s.profile,
  };
  for (const c of COLLECTIONS) out[c] = s[c];
  return out as unknown as Dataset;
}
