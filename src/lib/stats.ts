import type { Category, GrowthMeasurement, MemoryEvent, Word } from '@/domain/schema';
import { addDays, diffDays, monthKey, startOfWeek, toDayNumber, MONTHS_SHORT_PT, isValidISODate, addMonths } from './dates';
import { ageAt } from './age';
import { pluralize, lowerFirst } from './text';
import { importanceRank } from '@/domain/events';
import { wordDate } from './words';

/** Contagem por mês (AAAA-MM), preenchendo meses vazios entre o primeiro e o último. */
export function countByMonth(events: MemoryEvent[], from?: string, to?: string): Array<{ key: string; label: string; count: number; firsts: number }> {
  const dated = events.filter((e) => e.date);
  if (!dated.length && !from) return [];
  const keys = dated.map((e) => monthKey(e.date!)).sort();
  const start = from ? monthKey(from) : keys[0];
  const end = to ? monthKey(to) : keys[keys.length - 1];
  const counts = new Map<string, { count: number; firsts: number }>();
  for (const e of dated) {
    const k = monthKey(e.date!);
    const c = counts.get(k) ?? { count: 0, firsts: 0 };
    c.count++;
    if (e.isFirstTime) c.firsts++;
    counts.set(k, c);
  }
  const out: Array<{ key: string; label: string; count: number; firsts: number }> = [];
  let cursor = `${start}-01`;
  const last = `${end}-01`;
  let guard = 0;
  while (cursor <= last && guard++ < 1200) {
    const k = monthKey(cursor);
    const [y, m] = k.split('-').map(Number);
    out.push({ key: k, label: `${MONTHS_SHORT_PT[m - 1]}/${String(y).slice(2)}`, count: counts.get(k)?.count ?? 0, firsts: counts.get(k)?.firsts ?? 0 });
    cursor = addMonths(cursor, 1);
  }
  return out;
}

export function cumulative<T extends { count: number }>(series: T[]): Array<T & { total: number }> {
  let total = 0;
  return series.map((s) => ({ ...s, total: (total += s.count) }));
}

export function countByCategory(events: MemoryEvent[], categories: Category[]): Array<{ id: string; label: string; color: string; count: number }> {
  const counts = new Map<string, number>();
  for (const e of events) for (const c of e.categories) counts.set(c, (counts.get(c) ?? 0) + 1);
  return categories
    .map((c) => ({ id: c.id, label: c.label, color: c.color, count: counts.get(c.id) ?? 0 }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
}

/** Registros por semana (semana começando no domingo). */
export function countByWeek(events: MemoryEvent[]): Array<{ key: string; count: number }> {
  const dated = events.filter((e) => e.date).sort((a, b) => a.date!.localeCompare(b.date!));
  if (!dated.length) return [];
  const counts = new Map<string, number>();
  for (const e of dated) {
    const k = startOfWeek(e.date!);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const out: Array<{ key: string; count: number }> = [];
  let cursor = startOfWeek(dated[0].date!);
  const last = startOfWeek(dated[dated.length - 1].date!);
  let guard = 0;
  while (cursor <= last && guard++ < 6000) {
    out.push({ key: cursor, count: counts.get(cursor) ?? 0 });
    cursor = addDays(cursor, 7);
  }
  return out;
}

/** Registros por mês de vida. */
export function countByAgeMonth(events: MemoryEvent[], birthDate: string | null): Array<{ month: number; count: number; firsts: number }> {
  if (!birthDate) return [];
  const counts = new Map<number, { count: number; firsts: number }>();
  let max = 0;
  for (const e of events) {
    if (!e.date) continue;
    const age = ageAt(birthDate, e.date);
    if (age.beforeBirth) continue;
    max = Math.max(max, age.totalMonths);
    const c = counts.get(age.totalMonths) ?? { count: 0, firsts: 0 };
    c.count++;
    if (e.isFirstTime) c.firsts++;
    counts.set(age.totalMonths, c);
  }
  return Array.from({ length: max + 1 }, (_, m) => ({ month: m, count: counts.get(m)?.count ?? 0, firsts: counts.get(m)?.firsts ?? 0 }));
}

export function countMedia(events: MemoryEvent[]) {
  let photos = 0;
  let videos = 0;
  let audios = 0;
  let documents = 0;
  for (const e of events)
    for (const m of e.media) {
      if (m.type === 'photo') photos++;
      else if (m.type === 'video') videos++;
      else if (m.type === 'audio') audios++;
      else documents++;
    }
  return { photos, videos, audios, documents };
}

export function confirmedWords(words: Word[]): Word[] {
  return words.filter((w) => !w.deletedAt && w.firstConfirmedDate && ['palavra', 'expressao', 'frase'].includes(w.kind));
}

export function topLocations(events: MemoryEvent[], limit = 8) {
  const counts = new Map<string, number>();
  for (const e of events) {
    const name = e.location?.name?.trim();
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

/** Calor diário: número de registros por data. */
export function dailyCounts(events: MemoryEvent[]): Map<string, MemoryEvent[]> {
  const map = new Map<string, MemoryEvent[]>();
  for (const e of events) {
    if (!e.date) continue;
    const list = map.get(e.date) ?? [];
    list.push(e);
    map.set(e.date, list);
  }
  return map;
}

/** Intervalos (em dias) entre acontecimentos relacionados (memórias relacionadas). */
export function relatedIntervals(events: MemoryEvent[]): Array<{ from: MemoryEvent; to: MemoryEvent; days: number }> {
  const byId = new Map(events.map((e) => [e.id, e]));
  const out: Array<{ from: MemoryEvent; to: MemoryEvent; days: number }> = [];
  const seen = new Set<string>();
  for (const e of events) {
    for (const rid of e.relatedEvents) {
      const r = byId.get(rid);
      if (!r || !r.date || !e.date) continue;
      const [a, b] = e.date <= r.date ? [e, r] : [r, e];
      const key = `${a.id}|${b.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ from: a, to: b, days: diffDays(a.date!, b.date!) });
    }
  }
  return out.sort((x, y) => x.from.date!.localeCompare(y.from.date!));
}

/** Medição mais próxima de uma data, dentro de uma janela (dias). */
export function nearestMeasurement(growth: GrowthMeasurement[], date: string, field: 'weightKg' | 'lengthCm' | 'headCm', windowDays = 45): GrowthMeasurement | null {
  let best: GrowthMeasurement | null = null;
  let bestDist = Infinity;
  for (const g of growth) {
    if (g.deletedAt || g[field] === null) continue;
    const d = Math.abs(diffDays(g.date, date));
    if (d < bestDist && d <= windowDays) {
      best = g;
      bestDist = d;
    }
  }
  return best;
}

/** Última medição até a data (inclusive). */
export function lastMeasurementUntil(growth: GrowthMeasurement[], date: string, field: 'weightKg' | 'lengthCm' | 'headCm'): GrowthMeasurement | null {
  const list = growth.filter((g) => !g.deletedAt && g[field] !== null && g.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  return list[list.length - 1] ?? null;
}

/**
 * Resumo automático "O que Vicente anda descobrindo?" — gerado localmente com regras simples
 * a partir dos registros dos últimos dias. Não faz avaliações nem comparações clínicas.
 */
export function discoverySummary(params: { name: string; events: MemoryEvent[]; words: Word[]; categories: Category[]; today: string; days?: number }): {
  headline: string;
  paragraphs: string[];
  highlights: MemoryEvent[];
  windowDays: number;
} {
  const { name, events, words, categories, today } = params;
  let windowDays = params.days ?? 30;
  let recent = events.filter((e) => e.date && diffDays(e.date, today) >= 0 && diffDays(e.date, today) < windowDays);
  if (recent.length < 3) {
    windowDays = 60;
    recent = events.filter((e) => e.date && diffDays(e.date, today) >= 0 && diffDays(e.date, today) < windowDays);
  }
  if (!recent.length) {
    return {
      headline: `Ainda não há registros recentes de ${name}.`,
      paragraphs: ['Quando novas memórias forem registradas, este resumo será montado automaticamente a partir delas.'],
      highlights: [],
      windowDays,
    };
  }
  const catLabel = new Map(categories.map((c) => [c.id, c.label]));
  const counts = new Map<string, number>();
  for (const e of recent) for (const c of e.categories) counts.set(c, (counts.get(c) ?? 0) + 1);
  const topCats = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([id]) => (catLabel.get(id) ?? id).toLowerCase());
  const firsts = recent.filter((e) => e.isFirstTime).sort((a, b) => importanceRank(b) - importanceRank(a));
  const newWords = words.filter((w) => {
    const d = wordDate(w);
    return !w.deletedAt && d && diffDays(d, today) >= 0 && diffDays(d, today) < windowDays;
  });
  const places = [...new Set(recent.map((e) => e.location?.name).filter(Boolean))] as string[];

  const headline = topCats.length > 1 ? `${name} anda explorando ${topCats[0]} e ${topCats[1]}.` : `${name} anda explorando ${topCats[0] ?? 'o mundo'}.`;
  const paragraphs: string[] = [];
  paragraphs.push(
    `Nos últimos ${windowDays} dias, a família registrou ${pluralize(recent.length, 'momento', 'momentos')}${firsts.length ? `, entre eles ${pluralize(firsts.length, 'primeira vez', 'primeiras vezes')}` : ''}.`,
  );
  if (firsts.length) {
    const items = firsts.slice(0, 3).map((e) => lowerFirst(e.achievementPhrase ?? e.title));
    paragraphs.push(`Entre as novidades: ${items.length > 1 ? `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}` : items[0]}.`);
  }
  if (newWords.length) {
    const list = newWords.slice(0, 4).map((w) => `“${w.word}”${w.pronunciation && w.pronunciation !== w.word ? ` (${w.pronunciation})` : ''}`);
    paragraphs.push(`O dicionário ganhou ${pluralize(newWords.length, 'palavra nova', 'palavras novas')}: ${list.join(', ')}.`);
  }
  if (places.length) paragraphs.push(`Lugares desses dias: ${places.slice(0, 3).join(', ')}.`);
  return { headline, paragraphs, highlights: (firsts.length ? firsts : [...recent].sort((a, b) => importanceRank(b) - importanceRank(a))).slice(0, 4), windowDays };
}

/** Acontecimentos da mesma data (dia e mês) em anos anteriores. */
export function onThisDay(events: MemoryEvent[], today: string, toleranceDays = 0): MemoryEvent[] {
  const md = today.slice(5);
  const year = Number(today.slice(0, 4));
  return events
    .filter((e) => {
      if (!e.date || Number(e.date.slice(0, 4)) >= year) return false;
      if (e.datePrecision === 'month' || e.datePrecision === 'year' || e.datePrecision === 'unknown') return false;
      if (toleranceDays === 0) return e.date.slice(5) === md;
      const sameYear = `${e.date.slice(0, 4)}-${md}`;
      if (!isValidISODate(sameYear)) return false;
      return Math.abs(diffDays(e.date, sameYear)) <= toleranceDays;
    })
    .sort((a, b) => b.date!.localeCompare(a.date!));
}

export function daysSince(date: string, today: string): number {
  return toDayNumber(today) - toDayNumber(date);
}
