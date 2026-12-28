/**
 * Retrospectiva: resumo de um período (ano civil ou ano de vida) montado só com
 * o que foi registrado. Nada é inferido ou avaliado.
 */
import { addDays, addYears } from './dates';
import { hashString, seededRandom } from './random';
import { wordDate } from './words';
import { coverMedia, importanceRank, primaryCategoryOf } from '@/domain/events';
import type { Category, GrowthMeasurement, MediaRef, MemoryEvent, Person, Story, Word } from '@/domain/schema';

export type RetroPeriod = { kind: 'ano'; year: number } | { kind: 'vida'; n: number };

export interface RetroData {
  events: MemoryEvent[];
  words: Word[];
  growth: GrowthMeasurement[];
  stories: Story[];
  people: Person[];
  categories: Map<string, Category>;
}

export interface Retrospective {
  period: RetroPeriod;
  from: string;
  to: string;
  title: string;
  subtitle: string;
  events: MemoryEvent[];
  firsts: MemoryEvent[];
  highlights: MemoryEvent[];
  photos: Array<{ media: MediaRef; event: MemoryEvent }>;
  videos: number;
  newWords: Word[];
  topCategories: Array<{ category: Category; count: number }>;
  topPeople: Array<{ person: Person; count: number }>;
  /** Pessoas cadastradas diferentes que aparecem nas memórias do período. */
  peopleCount: number;
  places: number;
  months: Array<{ key: string; count: number }>;
  growth: { first: GrowthMeasurement; last: GrowthMeasurement } | null;
  story: Story | null;
}

export function periodRange(period: RetroPeriod, birthDate: string | null): { from: string; to: string } | null {
  if (period.kind === 'ano') return { from: `${period.year}-01-01`, to: `${period.year}-12-31` };
  if (!birthDate) return null;
  const from = addYears(birthDate, period.n - 1);
  return { from, to: addDays(addYears(birthDate, period.n), -1) };
}

const ordinal = (n: number) => `${n}º`;

export function buildRetrospective(data: RetroData, period: RetroPeriod, birthDate: string | null, name: string, today: string): Retrospective | null {
  const range = periodRange(period, birthDate);
  if (!range) return null;
  const to = range.to > today ? today : range.to;
  const inRange = (d: string | null) => d !== null && d >= range.from && d <= to;
  const events = data.events.filter((e) => !e.deletedAt && inRange(e.date)).sort((a, b) => a.date!.localeCompare(b.date!));
  const firsts = events.filter((e) => e.isFirstTime);
  const highlights = [...firsts].sort((a, b) => importanceRank(b) - importanceRank(a) || Number(b.isFavorite) - Number(a.isFavorite) || a.date!.localeCompare(b.date!)).slice(0, 6);
  const photoEvents = [...events].sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || importanceRank(b) - importanceRank(a) || a.date!.localeCompare(b.date!));
  const photos = photoEvents
    .map((e) => ({ media: coverMedia(e), event: e }))
    .filter((p): p is { media: MediaRef; event: MemoryEvent } => !!p.media && p.media.type === 'photo')
    .slice(0, 6);
  const catCounts = new Map<string, number>();
  for (const e of events) {
    const c = primaryCategoryOf(e, data.categories);
    catCounts.set(c.id, (catCounts.get(c.id) ?? 0) + 1);
  }
  const peopleCounts = new Map<string, number>();
  for (const e of events) for (const id of e.people) peopleCounts.set(id, (peopleCounts.get(id) ?? 0) + 1);
  const peopleMap = new Map(data.people.filter((p) => !p.deletedAt).map((p) => [p.id, p]));
  const months = new Map<string, number>();
  for (let d = range.from.slice(0, 7); d <= to.slice(0, 7);) {
    months.set(d, 0);
    const [y, m] = d.split('-').map(Number);
    d = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  for (const e of events) months.set(e.date!.slice(0, 7), (months.get(e.date!.slice(0, 7)) ?? 0) + 1);
  const growth = data.growth.filter((g) => !g.deletedAt && inRange(g.date) && (g.weightKg !== null || g.lengthCm !== null)).sort((a, b) => a.date.localeCompare(b.date));
  const stories = data.stories.filter((s) => !s.deletedAt && inRange(s.date));
  const rnd = seededRandom(hashString(`${range.from}${stories.length}`));
  const frases = stories.filter((s) => s.kind === 'frase');
  const pool = frases.length ? frases : stories;
  return {
    period,
    from: range.from,
    to,
    title: period.kind === 'ano' ? `${name} em ${period.year}` : `O ${ordinal(period.n)} ano de ${name}`,
    subtitle: period.kind === 'ano' ? 'Retrospectiva do ano' : 'Retrospectiva do ano de vida',
    events,
    firsts,
    highlights,
    photos,
    videos: events.reduce((n, e) => n + e.media.filter((m) => m.type === 'video').length, 0),
    newWords: data.words.filter((w) => !w.deletedAt && inRange(wordDate(w))).sort((a, b) => wordDate(a)!.localeCompare(wordDate(b)!)),
    topCategories: [...catCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => ({ category: data.categories.get(id)!, count }))
      .filter((c) => c.category),
    topPeople: [...peopleCounts.entries()]
      .filter(([id]) => peopleMap.has(id))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => ({ person: peopleMap.get(id)!, count })),
    peopleCount: [...peopleCounts.keys()].filter((id) => peopleMap.has(id)).length,
    places: new Set(events.map((e) => e.location?.name?.trim()).filter(Boolean)).size,
    months: [...months.entries()].map(([key, count]) => ({ key, count })),
    growth: growth.length >= 2 ? { first: growth[0], last: growth[growth.length - 1] } : null,
    story: pool.length ? pool[Math.floor(rnd() * pool.length)] : null,
  };
}

/** Períodos disponíveis: anos civis com registros (ou desde o nascimento) e anos de vida já iniciados. */
export function availablePeriods(events: MemoryEvent[], birthDate: string | null, today: string): RetroPeriod[] {
  const thisYear = Number(today.slice(0, 4));
  const years = new Set<number>(events.filter((e) => !e.deletedAt && e.date && e.date <= today).map((e) => Number(e.date!.slice(0, 4))));
  if (birthDate) for (let y = Number(birthDate.slice(0, 4)); y <= thisYear; y++) years.add(y);
  const out: RetroPeriod[] = [...years].sort((a, b) => b - a).map((year) => ({ kind: 'ano', year }));
  if (birthDate && birthDate <= today) {
    let n = 1;
    while (addYears(birthDate, n - 1) <= today) n++;
    for (let i = n - 1; i >= 1; i--) out.push({ kind: 'vida', n: i });
  }
  return out;
}

export const periodKey = (p: RetroPeriod) => (p.kind === 'ano' ? String(p.year) : `vida-${p.n}`);
export function parsePeriodKey(key: string | undefined): RetroPeriod | null {
  if (!key) return null;
  if (/^\d{4}$/.test(key)) return { kind: 'ano', year: Number(key) };
  const m = /^vida-(\d{1,3})$/.exec(key);
  return m && Number(m[1]) >= 1 ? { kind: 'vida', n: Number(m[1]) } : null;
}
