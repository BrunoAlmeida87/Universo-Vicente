/**
 * "Meu ano em pixels": um quadradinho por dia do ano, colorido pelo que foi
 * registrado naquele dia. Mostra frequência de registro — não desenvolvimento.
 */
import { daysInMonth, isValidISODate } from './dates';
import type { MemoryEvent } from '@/domain/schema';
import { importanceRank } from '@/domain/events';

export interface PixelDay {
  date: string;
  events: MemoryEvent[];
  /** Categoria principal da memória mais marcante do dia (importância, depois primeira vez). */
  dominantCategory: string | null;
  hasFirst: boolean;
}

export interface PixelYear {
  year: number;
  days: Map<string, PixelDay>;
  /** Memórias do ano com data só de mês/ano (sem dia exato). */
  withoutDay: number;
  months: Array<{ month: number; daysWithRecords: number; records: number; firsts: number }>;
  daysWithRecords: number;
  longestStreak: { length: number; from: string | null; to: string | null };
}

const isDayPrecise = (e: MemoryEvent) => e.datePrecision === 'exact' || e.datePrecision === 'approximate' || e.datePrecision === 'range';

export function pixelYear(events: MemoryEvent[], year: number): PixelYear {
  const days = new Map<string, PixelDay>();
  let withoutDay = 0;
  for (const e of events) {
    if (!e.date || Number(e.date.slice(0, 4)) !== year) continue;
    if (!isDayPrecise(e)) {
      withoutDay++;
      continue;
    }
    const d = days.get(e.date) ?? { date: e.date, events: [], dominantCategory: null, hasFirst: false };
    d.events.push(e);
    if (e.isFirstTime) d.hasFirst = true;
    days.set(e.date, d);
  }
  for (const d of days.values()) {
    const top = [...d.events].sort((a, b) => importanceRank(b) - importanceRank(a) || Number(!!b.isFirstTime) - Number(!!a.isFirstTime) || a.title.localeCompare(b.title))[0];
    d.dominantCategory = top.categories[0] ?? 'sem-categoria';
  }
  const months = Array.from({ length: 12 }, (_, i) => {
    const prefix = `${year}-${String(i + 1).padStart(2, '0')}`;
    const list = [...days.values()].filter((d) => d.date.startsWith(prefix));
    return {
      month: i + 1,
      daysWithRecords: list.length,
      records: list.reduce((n, d) => n + d.events.length, 0),
      firsts: list.reduce((n, d) => n + d.events.filter((e) => e.isFirstTime).length, 0),
    };
  });
  // Maior sequência de dias seguidos com algum registro.
  let best = { length: 0, from: null as string | null, to: null as string | null };
  let run = 0;
  let start: string | null = null;
  for (let m = 1; m <= 12; m++)
    for (let d = 1; d <= daysInMonth(year, m); d++) {
      const iso = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (days.has(iso)) {
        if (run === 0) start = iso;
        run++;
        if (run > best.length) best = { length: run, from: start, to: iso };
      } else run = 0;
    }
  return { year, days, withoutDay, months, daysWithRecords: days.size, longestStreak: best };
}

/** Faixas de quantidade por dia (1, 2, 3–4, 5–7, 8+), índice 0–4 na rampa sequencial. */
export const HEAT_BUCKETS = [
  { min: 1, label: '1' },
  { min: 2, label: '2' },
  { min: 3, label: '3–4' },
  { min: 5, label: '5–7' },
  { min: 8, label: '8+' },
];
export function heatBucket(count: number): number {
  let idx = -1;
  for (let i = 0; i < HEAT_BUCKETS.length; i++) if (count >= HEAT_BUCKETS[i].min) idx = i;
  return idx;
}

export function isoOf(year: number, month: number, day: number): string | null {
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidISODate(iso) ? iso : null;
}
