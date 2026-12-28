/**
 * "Momentos": recortes do registro ao redor de uma data, usados pela Máquina do
 * tempo e por Compare dois momentos. Tudo é contagem do que foi anotado — nenhum
 * número aqui mede desenvolvimento.
 */
import { addDays, diffDays } from './dates';
import { lastMeasurementUntil } from './stats';
import { wordDate } from './words';
import type { GrowthMeasurement, MediaRef, MemoryEvent, Story, Word } from '@/domain/schema';

export interface MomentData {
  events: MemoryEvent[];
  words: Word[];
  growth: GrowthMeasurement[];
  stories: Story[];
}

export interface Moment {
  date: string;
  from: string;
  to: string;
  /** Memórias com data dentro da janela, da mais próxima para a mais distante. */
  events: MemoryEvent[];
  firsts: MemoryEvent[];
  photos: Array<{ media: MediaRef; event: MemoryEvent }>;
  /** Entradas do dicionário com data até o dia (inclusive). */
  wordsUntil: number;
  /** Entradas do dicionário que apareceram dentro da janela. */
  newWords: Word[];
  stories: Story[];
  weight: GrowthMeasurement | null;
  length: GrowthMeasurement | null;
  head: GrowthMeasurement | null;
  /** Memórias registradas até o dia (inclusive). */
  eventsUntil: number;
}

/** Janela de ±`radius` dias ao redor da data. Só entram memórias com data precisa o bastante. */
export function momentAt(data: MomentData, date: string, radius = 15, today?: string): Moment {
  const from = addDays(date, -radius);
  const end = addDays(date, radius);
  // A janela nunca passa de hoje.
  const to = today && end > today ? today : end;
  const active = data.events.filter((e) => !e.deletedAt && e.date);
  const inWindow = active
    .filter((e) => e.date! >= from && e.date! <= to && e.datePrecision !== 'year' && e.datePrecision !== 'unknown')
    .sort((a, b) => Math.abs(diffDays(date, a.date!)) - Math.abs(diffDays(date, b.date!)) || a.date!.localeCompare(b.date!));
  const words = data.words.filter((w) => !w.deletedAt);
  return {
    date,
    from,
    to,
    events: inWindow,
    firsts: inWindow.filter((e) => e.isFirstTime),
    photos: inWindow.flatMap((e) => e.media.filter((m) => m.type === 'photo').map((media) => ({ media, event: e }))),
    wordsUntil: words.filter((w) => {
      const d = wordDate(w);
      return d !== null && d <= date;
    }).length,
    newWords: words.filter((w) => {
      const d = wordDate(w);
      return d !== null && d >= from && d <= to;
    }),
    stories: data.stories.filter((s) => !s.deletedAt && s.date && s.date >= from && s.date <= to),
    weight: lastMeasurementUntil(data.growth, date, 'weightKg'),
    length: lastMeasurementUntil(data.growth, date, 'lengthCm'),
    head: lastMeasurementUntil(data.growth, date, 'headCm'),
    eventsUntil: active.filter((e) => e.date! <= date).length,
  };
}

/** Diferença entre duas medidas (B − A) quando ambas existem e são de datas diferentes. */
export function measurementDelta(a: GrowthMeasurement | null, b: GrowthMeasurement | null, field: 'weightKg' | 'lengthCm' | 'headCm'): number | null {
  if (!a || !b || a.id === b.id) return null;
  const va = a[field];
  const vb = b[field];
  if (va === null || vb === null) return null;
  return +(vb - va).toFixed(2);
}

/** Distância (em dias) da medida até a data do momento: medidas antigas são sinalizadas na tela. */
export function measurementAgeDays(m: GrowthMeasurement | null, date: string): number | null {
  return m ? diffDays(m.date, date) : null;
}
