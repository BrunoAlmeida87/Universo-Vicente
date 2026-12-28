import type { Category, DatePrecision, MemoryEvent, Person, SourceType } from '@/domain/schema';
import { DATE_PRECISION_LABELS, SOURCE_TYPE_LABELS, IMPORTANCE_LABELS } from '@/domain/labels';
import { ageAt } from './age';
import { dayOf, formatShortDate, isValidISODate, monthOf, yearOf, MONTHS_PT } from './dates';
import { matchesQuery, normalizeText } from './text';

/**
 * Motor de filtros combináveis (semelhante aos "segmentadores" do Power BI).
 *
 * - Cada grupo de seleção múltipla aceita OU (qualquer valor) ou E (todos os valores).
 * - Entre grupos, o combinador global define E (todos os critérios) ou OU (qualquer critério).
 * - Os contadores de cada faceta consideram todos os outros filtros ativos (filtro cruzado).
 */

export type Tri = 'any' | 'yes' | 'no';
/** Para campos que podem não ter sido informados (ex.: "primeira vez" vindo de um arquivo). */
export type TriUnset = Tri | 'unset';
/** Valor de filtro para "não informado" em listas de importância (0) e de tipo de origem. */
export const UNSET_IMPORTANCE = 0;
export const UNSET_SOURCE_TYPE = 'nao-informado';
export type SourceTypeFilter = SourceType | typeof UNSET_SOURCE_TYPE;
export type GroupMode = 'or' | 'and';

export interface FilterState {
  text: string;
  years: number[];
  months: number[];
  days: number[];
  dateFrom: string | null;
  dateTo: string | null;
  ageMonthsFrom: number | null;
  ageMonthsTo: number | null;
  ageYears: number[];
  categories: string[];
  categoriesMode: GroupMode;
  subcategories: string[];
  people: string[];
  peopleMode: GroupMode;
  locations: string[];
  importance: number[];
  firstTime: TriUnset;
  favorite: Tri;
  hasPhoto: Tri;
  hasVideo: Tri;
  hasAudio: Tri;
  tags: string[];
  tagsMode: GroupMode;
  sources: string[];
  sourceTypes: SourceTypeFilter[];
  precisions: DatePrecision[];
  combinator: GroupMode;
}

export function emptyFilter(): FilterState {
  return {
    text: '',
    years: [],
    months: [],
    days: [],
    dateFrom: null,
    dateTo: null,
    ageMonthsFrom: null,
    ageMonthsTo: null,
    ageYears: [],
    categories: [],
    categoriesMode: 'or',
    subcategories: [],
    people: [],
    peopleMode: 'or',
    locations: [],
    importance: [],
    firstTime: 'any',
    favorite: 'any',
    hasPhoto: 'any',
    hasVideo: 'any',
    hasAudio: 'any',
    tags: [],
    tagsMode: 'or',
    sources: [],
    sourceTypes: [],
    precisions: [],
    combinator: 'and',
  };
}

/** Normaliza um objeto parcial (ex.: vindo de um filtro salvo) para o formato completo. */
export function coerceFilter(raw: unknown): FilterState {
  const base = emptyFilter();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const out = { ...base } as Record<string, unknown>;
  for (const key of Object.keys(base) as Array<keyof FilterState>) {
    const value = obj[key];
    const def = base[key];
    if (value === undefined) continue;
    if (Array.isArray(def) && Array.isArray(value)) out[key] = value;
    else if (typeof def === typeof value) out[key] = value;
    else if (def === null && (typeof value === 'string' || typeof value === 'number' || value === null)) out[key] = value;
  }
  return out as unknown as FilterState;
}

export type FacetKey =
  | 'text'
  | 'years'
  | 'months'
  | 'days'
  | 'dateRange'
  | 'ageMonths'
  | 'ageYears'
  | 'categories'
  | 'subcategories'
  | 'people'
  | 'locations'
  | 'importance'
  | 'firstTime'
  | 'favorite'
  | 'hasPhoto'
  | 'hasVideo'
  | 'hasAudio'
  | 'tags'
  | 'sources'
  | 'sourceTypes'
  | 'precisions';

export interface FilterContext {
  birthDate: string | null;
  searchIndex: Map<string, string>;
}

interface Predicate {
  key: FacetKey;
  test: (event: MemoryEvent) => boolean;
}

function ageMonthsOf(event: MemoryEvent, birthDate: string | null): number | null {
  if (!birthDate || !event.date) return null;
  const age = ageAt(birthDate, event.date);
  return age.beforeBirth ? -1 : age.totalMonths;
}

function groupTest(values: string[], mode: GroupMode, selected: string[]): boolean {
  if (mode === 'and') return selected.every((s) => values.includes(s));
  return selected.some((s) => values.includes(s));
}

function triTest(value: boolean | null, tri: TriUnset): boolean {
  if (tri === 'any') return true;
  if (tri === 'unset') return value === null;
  return tri === 'yes' ? value === true : value === false;
}

export function locationKey(event: MemoryEvent): string | null {
  const name = event.location?.name?.trim();
  return name ? name : null;
}

export function buildPredicates(filter: FilterState, ctx: FilterContext): Predicate[] {
  const p: Predicate[] = [];
  if (filter.text.trim()) {
    const q = filter.text;
    p.push({ key: 'text', test: (e) => matchesQuery(ctx.searchIndex.get(e.id) ?? normalizeText(e.title), q) });
  }
  if (filter.years.length) p.push({ key: 'years', test: (e) => !!e.date && filter.years.includes(yearOf(e.date)) });
  if (filter.months.length) p.push({ key: 'months', test: (e) => !!e.date && filter.months.includes(monthOf(e.date)) });
  if (filter.days.length) p.push({ key: 'days', test: (e) => !!e.date && filter.days.includes(dayOf(e.date)) });
  if (filter.dateFrom || filter.dateTo) {
    const from = filter.dateFrom && isValidISODate(filter.dateFrom) ? filter.dateFrom : null;
    const to = filter.dateTo && isValidISODate(filter.dateTo) ? filter.dateTo : null;
    p.push({
      key: 'dateRange',
      test: (e) => {
        if (!e.date) return false;
        const end = e.dateEnd ?? e.date;
        if (from && end < from) return false;
        if (to && e.date > to) return false;
        return true;
      },
    });
  }
  if (ctx.birthDate && (filter.ageMonthsFrom !== null || filter.ageMonthsTo !== null)) {
    p.push({
      key: 'ageMonths',
      test: (e) => {
        const m = ageMonthsOf(e, ctx.birthDate);
        if (m === null) return false;
        if (filter.ageMonthsFrom !== null && m < filter.ageMonthsFrom) return false;
        if (filter.ageMonthsTo !== null && m > filter.ageMonthsTo) return false;
        return true;
      },
    });
  }
  if (ctx.birthDate && filter.ageYears.length) {
    p.push({
      key: 'ageYears',
      test: (e) => {
        const m = ageMonthsOf(e, ctx.birthDate);
        return m !== null && m >= 0 && filter.ageYears.includes(Math.floor(m / 12));
      },
    });
  }
  if (filter.categories.length) p.push({ key: 'categories', test: (e) => groupTest(e.categories, filter.categoriesMode, filter.categories) });
  if (filter.subcategories.length) p.push({ key: 'subcategories', test: (e) => filter.subcategories.some((s) => e.subcategories.includes(s)) });
  if (filter.people.length) p.push({ key: 'people', test: (e) => groupTest(e.people, filter.peopleMode, filter.people) });
  if (filter.locations.length)
    p.push({
      key: 'locations',
      test: (e) => {
        const k = locationKey(e);
        return !!k && filter.locations.includes(k);
      },
    });
  if (filter.importance.length) p.push({ key: 'importance', test: (e) => filter.importance.includes(e.importance ?? UNSET_IMPORTANCE) });
  if (filter.firstTime !== 'any') p.push({ key: 'firstTime', test: (e) => triTest(e.isFirstTime, filter.firstTime) });
  if (filter.favorite !== 'any') p.push({ key: 'favorite', test: (e) => triTest(e.isFavorite, filter.favorite) });
  if (filter.hasPhoto !== 'any')
    p.push({
      key: 'hasPhoto',
      test: (e) =>
        triTest(
          e.media.some((m) => m.type === 'photo'),
          filter.hasPhoto,
        ),
    });
  if (filter.hasVideo !== 'any')
    p.push({
      key: 'hasVideo',
      test: (e) =>
        triTest(
          e.media.some((m) => m.type === 'video'),
          filter.hasVideo,
        ),
    });
  if (filter.hasAudio !== 'any')
    p.push({
      key: 'hasAudio',
      test: (e) =>
        triTest(
          e.media.some((m) => m.type === 'audio'),
          filter.hasAudio,
        ),
    });
  if (filter.tags.length) {
    const wanted = filter.tags.map(normalizeText);
    p.push({ key: 'tags', test: (e) => groupTest(e.tags.map(normalizeText), filter.tagsMode, wanted) });
  }
  if (filter.sources.length) p.push({ key: 'sources', test: (e) => filter.sources.includes(e.source.trim()) });
  if (filter.sourceTypes.length) p.push({ key: 'sourceTypes', test: (e) => filter.sourceTypes.includes(e.sourceType ?? UNSET_SOURCE_TYPE) });
  if (filter.precisions.length) p.push({ key: 'precisions', test: (e) => filter.precisions.includes(e.datePrecision) });
  return p;
}

function matches(event: MemoryEvent, predicates: Predicate[], combinator: GroupMode, exclude?: FacetKey): boolean {
  let any = false;
  let considered = 0;
  for (const pred of predicates) {
    if (pred.key === exclude) continue;
    considered++;
    const ok = pred.test(event);
    if (combinator === 'and' && !ok) return false;
    if (ok) any = true;
  }
  return combinator === 'and' || considered === 0 || any;
}

export function applyFilter(events: MemoryEvent[], filter: FilterState, ctx: FilterContext): MemoryEvent[] {
  const predicates = buildPredicates(filter, ctx);
  if (!predicates.length) return events;
  return events.filter((e) => matches(e, predicates, filter.combinator));
}

export function countActiveFilters(filter: FilterState): number {
  const ctx: FilterContext = { birthDate: '2000-01-01', searchIndex: new Map() };
  return buildPredicates(filter, ctx).length;
}

export function isFilterActive(filter: FilterState): boolean {
  return countActiveFilters(filter) > 0;
}

/** Índice de busca tolerante a acentos e maiúsculas. */
export function buildSearchIndex(events: MemoryEvent[], people: Person[], categories: Category[]): Map<string, string> {
  const personNames = new Map(people.map((p) => [p.id, `${p.name} ${p.nickname ?? ''}`]));
  const categoryLabels = new Map(categories.map((c) => [c.id, c.label]));
  const index = new Map<string, string>();
  for (const e of events) {
    index.set(
      e.id,
      normalizeText(
        [
          e.title,
          e.shortDescription,
          e.description,
          e.tags.join(' '),
          e.location?.name ?? '',
          e.people.map((id) => personNames.get(id) ?? '').join(' '),
          e.categories.map((id) => categoryLabels.get(id) ?? '').join(' '),
          e.subcategories.join(' '),
          e.parentNotes,
          e.originalReport,
          e.developmentNotes,
          e.source,
          e.achievementPhrase ?? '',
        ].join(' '),
      ),
    );
  }
  return index;
}

/* -------------------------------------------------------------------------- */
/*                               Facetas e contagens                           */
/* -------------------------------------------------------------------------- */

export interface FacetOption<V extends string | number = string> {
  value: V;
  label: string;
  count: number;
  color?: string;
}

export interface Facets {
  years: FacetOption<number>[];
  months: FacetOption<number>[];
  ageYears: FacetOption<number>[];
  categories: FacetOption[];
  subcategories: FacetOption[];
  people: FacetOption[];
  locations: FacetOption[];
  importance: FacetOption<number>[];
  tags: FacetOption[];
  sources: FacetOption[];
  sourceTypes: FacetOption[];
  precisions: FacetOption[];
  flags: Record<'firstTime' | 'favorite' | 'hasPhoto' | 'hasVideo' | 'hasAudio', { yes: number; no: number; unset: number }>;
}

function bump<K>(map: Map<K, number>, key: K) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

export function computeFacets(events: MemoryEvent[], filter: FilterState, ctx: FilterContext, meta: { categories: Category[]; people: Person[] }): Facets {
  const predicates = buildPredicates(filter, ctx);
  const base = (key: FacetKey) => (predicates.length ? events.filter((e) => matches(e, predicates, filter.combinator === 'or' ? 'and' : filter.combinator, key)) : events);
  // Em modo OU, os contadores mostram o total de cada opção sem considerar os demais grupos.
  const pool = (key: FacetKey) => (filter.combinator === 'or' ? events : base(key));

  const years = new Map<number, number>();
  for (const e of pool('years')) if (e.date) bump(years, yearOf(e.date));
  const months = new Map<number, number>();
  for (const e of pool('months')) if (e.date) bump(months, monthOf(e.date));
  const ageYears = new Map<number, number>();
  if (ctx.birthDate) {
    for (const e of pool('ageYears')) {
      const m = ageMonthsOf(e, ctx.birthDate);
      if (m !== null && m >= 0) bump(ageYears, Math.floor(m / 12));
    }
  }
  const categories = new Map<string, number>();
  for (const e of pool('categories')) for (const c of e.categories) bump(categories, c);
  const subcategories = new Map<string, number>();
  for (const e of pool('subcategories')) for (const s of e.subcategories) bump(subcategories, s);
  const people = new Map<string, number>();
  for (const e of pool('people')) for (const p of e.people) bump(people, p);
  const locations = new Map<string, number>();
  for (const e of pool('locations')) {
    const k = locationKey(e);
    if (k) bump(locations, k);
  }
  const importance = new Map<number, number>();
  for (const e of pool('importance')) bump(importance, e.importance ?? UNSET_IMPORTANCE);
  const tags = new Map<string, number>();
  const tagLabels = new Map<string, string>();
  for (const e of pool('tags'))
    for (const t of e.tags) {
      const key = normalizeText(t);
      if (!tagLabels.has(key)) tagLabels.set(key, t);
      bump(tags, key);
    }
  const sources = new Map<string, number>();
  for (const e of pool('sources')) if (e.source.trim()) bump(sources, e.source.trim());
  const sourceTypes = new Map<string, number>();
  for (const e of pool('sourceTypes')) bump(sourceTypes, e.sourceType ?? UNSET_SOURCE_TYPE);
  const precisions = new Map<string, number>();
  for (const e of pool('precisions')) bump(precisions, e.datePrecision);

  const flagCount = (key: 'firstTime' | 'favorite' | 'hasPhoto' | 'hasVideo' | 'hasAudio', test: (e: MemoryEvent) => boolean | null) => {
    let yes = 0;
    let no = 0;
    let unset = 0;
    for (const e of pool(key)) {
      const v = test(e);
      if (v === null) unset++;
      else if (v) yes++;
      else no++;
    }
    return { yes, no, unset };
  };

  const personById = new Map(meta.people.map((p) => [p.id, p]));

  return {
    years: [...years.entries()].sort((a, b) => a[0] - b[0]).map(([value, count]) => ({ value, label: String(value), count })),
    months: Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: MONTHS_PT[i], count: months.get(i + 1) ?? 0 })),
    ageYears: [...ageYears.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([value, count]) => ({ value, label: value === 0 ? 'Primeiro ano' : `${value} ${value === 1 ? 'ano' : 'anos'}`, count })),
    categories: meta.categories.filter((c) => !c.hidden || categories.has(c.id)).map((c) => ({ value: c.id, label: c.label, count: categories.get(c.id) ?? 0, color: c.color })),
    subcategories: [...subcategories.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, label: value, count })),
    people: meta.people
      .filter((p) => !p.deletedAt)
      .map((p) => ({ value: p.id, label: p.name, count: people.get(p.id) ?? 0, color: p.color ?? undefined }))
      .concat([...people.keys()].filter((id) => !personById.has(id)).map((id) => ({ value: id, label: id, count: people.get(id) ?? 0, color: undefined }))),
    locations: [...locations.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, label: value, count })),
    importance: [5, 4, 3, 2, 1]
      .map((v) => ({ value: v, label: IMPORTANCE_LABELS[v], count: importance.get(v) ?? 0 }))
      .concat(importance.get(UNSET_IMPORTANCE) ? [{ value: UNSET_IMPORTANCE, label: 'Não informada', count: importance.get(UNSET_IMPORTANCE)! }] : []),
    tags: [...tags.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, label: tagLabels.get(value) ?? value, count })),
    sources: [...sources.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, label: value, count })),
    sourceTypes: (Object.keys(SOURCE_TYPE_LABELS) as SourceType[])
      .map((v): FacetOption => ({ value: v, label: SOURCE_TYPE_LABELS[v], count: sourceTypes.get(v) ?? 0 }))
      .concat([{ value: UNSET_SOURCE_TYPE, label: 'Não informado', count: sourceTypes.get(UNSET_SOURCE_TYPE) ?? 0 }]),
    precisions: (Object.keys(DATE_PRECISION_LABELS) as DatePrecision[]).map((v) => ({ value: v, label: DATE_PRECISION_LABELS[v], count: precisions.get(v) ?? 0 })),
    flags: {
      firstTime: flagCount('firstTime', (e) => e.isFirstTime),
      favorite: flagCount('favorite', (e) => e.isFavorite),
      hasPhoto: flagCount('hasPhoto', (e) => e.media.some((m) => m.type === 'photo')),
      hasVideo: flagCount('hasVideo', (e) => e.media.some((m) => m.type === 'video')),
      hasAudio: flagCount('hasAudio', (e) => e.media.some((m) => m.type === 'audio')),
    },
  };
}

/* -------------------------------------------------------------------------- */
/*                                Chips ativos                                 */
/* -------------------------------------------------------------------------- */

export interface FilterChip {
  id: string;
  label: string;
  remove: (filter: FilterState) => FilterState;
}

const TRI_LABELS: Record<'firstTime' | 'favorite' | 'hasPhoto' | 'hasVideo' | 'hasAudio', [string, string, string]> = {
  firstTime: ['Primeiras vezes', 'Não é primeira vez', '“Primeira vez” não informado'],
  favorite: ['Favoritos', 'Não favoritos', ''],
  hasPhoto: ['Com fotografia', 'Sem fotografia', ''],
  hasVideo: ['Com vídeo', 'Sem vídeo', ''],
  hasAudio: ['Com áudio', 'Sem áudio', ''],
};

export function filterChips(filter: FilterState, meta: { categories: Category[]; people: Person[] }): FilterChip[] {
  const chips: FilterChip[] = [];
  const cat = new Map(meta.categories.map((c) => [c.id, c.label]));
  const ppl = new Map(meta.people.map((p) => [p.id, p.name]));
  if (filter.text.trim()) chips.push({ id: 'text', label: `“${filter.text.trim()}”`, remove: (f) => ({ ...f, text: '' }) });
  for (const y of filter.years) chips.push({ id: `y-${y}`, label: String(y), remove: (f) => ({ ...f, years: f.years.filter((v) => v !== y) }) });
  for (const m of filter.months) chips.push({ id: `m-${m}`, label: MONTHS_PT[m - 1], remove: (f) => ({ ...f, months: f.months.filter((v) => v !== m) }) });
  for (const d of filter.days) chips.push({ id: `d-${d}`, label: `Dia ${d}`, remove: (f) => ({ ...f, days: f.days.filter((v) => v !== d) }) });
  if (filter.dateFrom || filter.dateTo) {
    const from = filter.dateFrom && isValidISODate(filter.dateFrom) ? formatShortDate(filter.dateFrom) : '…';
    const to = filter.dateTo && isValidISODate(filter.dateTo) ? formatShortDate(filter.dateTo) : '…';
    chips.push({ id: 'range', label: `${from} → ${to}`, remove: (f) => ({ ...f, dateFrom: null, dateTo: null }) });
  }
  if (filter.ageMonthsFrom !== null || filter.ageMonthsTo !== null)
    chips.push({
      id: 'age',
      label: `Idade ${filter.ageMonthsFrom ?? 0}–${filter.ageMonthsTo ?? '…'} meses`,
      remove: (f) => ({ ...f, ageMonthsFrom: null, ageMonthsTo: null }),
    });
  for (const a of filter.ageYears)
    chips.push({ id: `ay-${a}`, label: a === 0 ? 'Primeiro ano' : `${a} anos`, remove: (f) => ({ ...f, ageYears: f.ageYears.filter((v) => v !== a) }) });
  for (const c of filter.categories) chips.push({ id: `c-${c}`, label: cat.get(c) ?? c, remove: (f) => ({ ...f, categories: f.categories.filter((v) => v !== c) }) });
  for (const s of filter.subcategories) chips.push({ id: `s-${s}`, label: s, remove: (f) => ({ ...f, subcategories: f.subcategories.filter((v) => v !== s) }) });
  for (const p of filter.people) chips.push({ id: `p-${p}`, label: ppl.get(p) ?? p, remove: (f) => ({ ...f, people: f.people.filter((v) => v !== p) }) });
  for (const l of filter.locations) chips.push({ id: `l-${l}`, label: l, remove: (f) => ({ ...f, locations: f.locations.filter((v) => v !== l) }) });
  for (const i of filter.importance)
    chips.push({
      id: `i-${i}`,
      label: i === UNSET_IMPORTANCE ? 'Importância não informada' : `Importância ${i}`,
      remove: (f) => ({ ...f, importance: f.importance.filter((v) => v !== i) }),
    });
  for (const key of Object.keys(TRI_LABELS) as Array<keyof typeof TRI_LABELS>) {
    if (filter[key] !== 'any') chips.push({ id: key, label: TRI_LABELS[key][filter[key] === 'yes' ? 0 : filter[key] === 'no' ? 1 : 2], remove: (f) => ({ ...f, [key]: 'any' }) });
  }
  for (const t of filter.tags) chips.push({ id: `t-${t}`, label: `#${t}`, remove: (f) => ({ ...f, tags: f.tags.filter((v) => v !== t) }) });
  for (const s of filter.sources) chips.push({ id: `src-${s}`, label: s, remove: (f) => ({ ...f, sources: f.sources.filter((v) => v !== s) }) });
  for (const s of filter.sourceTypes)
    chips.push({
      id: `st-${s}`,
      label: s === UNSET_SOURCE_TYPE ? 'Tipo de origem não informado' : SOURCE_TYPE_LABELS[s],
      remove: (f) => ({ ...f, sourceTypes: f.sourceTypes.filter((v) => v !== s) }),
    });
  for (const p of filter.precisions) chips.push({ id: `pr-${p}`, label: DATE_PRECISION_LABELS[p], remove: (f) => ({ ...f, precisions: f.precisions.filter((v) => v !== p) }) });
  return chips;
}

export function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}
