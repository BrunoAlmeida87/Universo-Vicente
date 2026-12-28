import type { Category, MemoryEvent } from './schema';
import { FALLBACK_CATEGORY } from './categories';
import { formatLongDate, formatMonthYear, formatShortDate, parseISODate, MONTHS_PT, toDayNumber } from '@/lib/dates';
import { safeAgeAt, formatAgeLabel, type Age } from '@/lib/age';

/** Chave de ordenação cronológica: eventos sem data vão para o fim. */
export function eventSortKey(event: MemoryEvent): number {
  return event.date ? toDayNumber(event.date) : Number.POSITIVE_INFINITY;
}

export function compareEvents(a: MemoryEvent, b: MemoryEvent): number {
  const diff = eventSortKey(a) - eventSortKey(b);
  if (diff !== 0 && Number.isFinite(diff)) return diff;
  if (!Number.isFinite(eventSortKey(a)) && Number.isFinite(eventSortKey(b))) return 1;
  if (Number.isFinite(eventSortKey(a)) && !Number.isFinite(eventSortKey(b))) return -1;
  return (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.title.localeCompare(b.title, 'pt-BR');
}

export function sortEvents(events: MemoryEvent[], direction: 'asc' | 'desc' = 'asc'): MemoryEvent[] {
  const sorted = [...events].sort(compareEvents);
  if (direction === 'desc') {
    // Eventos sem data continuam no fim em ordem decrescente.
    const dated = sorted.filter((e) => e.date).reverse();
    const undated = sorted.filter((e) => !e.date);
    return [...dated, ...undated];
  }
  return sorted;
}

/** Texto da data respeitando a precisão. */
export function formatEventDate(event: Pick<MemoryEvent, 'date' | 'datePrecision' | 'dateEnd'>, style: 'long' | 'short' = 'long'): string {
  if (!event.date) return 'Data não confirmada';
  const fmt = style === 'long' ? formatLongDate : (d: string) => formatShortDate(d);
  switch (event.datePrecision) {
    case 'exact':
      return fmt(event.date);
    case 'approximate':
      return `Por volta de ${fmt(event.date)}`;
    case 'month':
      return capitalizeFirst(formatMonthYear(event.date));
    case 'year':
      return `Em ${parseISODate(event.date).y}`;
    case 'range':
      return event.dateEnd ? `${fmt(event.date)} — ${fmt(event.dateEnd)}` : `A partir de ${fmt(event.date)}`;
    case 'unknown':
      return `Data incerta (≈ ${formatMonthYear(event.date)})`;
    default:
      return fmt(event.date);
  }
}

function capitalizeFirst(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Para ordenar: importância não informada fica depois de qualquer valor informado. */
export function importanceRank(event: Pick<MemoryEvent, 'importance'>): number {
  return event.importance ?? 0;
}

/** Peso visual (tamanho de estrela, sorteio) quando a importância não foi informada. Não é gravado. */
export function importanceWeight(event: Pick<MemoryEvent, 'importance'>): number {
  return event.importance ?? 3;
}

export function eventAge(event: Pick<MemoryEvent, 'date'>, birthDate: string | null): Age | null {
  return safeAgeAt(birthDate, event.date);
}

export function eventAgeLabel(event: Pick<MemoryEvent, 'date' | 'datePrecision'>, birthDate: string | null): string | null {
  const age = eventAge(event, birthDate);
  if (!age) return null;
  const label = formatAgeLabel(age);
  return event.datePrecision === 'exact' ? label : `≈ ${label}`;
}

export function categoryMap(categories: Category[]): Map<string, Category> {
  return new Map(categories.map((c) => [c.id, c]));
}

export function primaryCategoryOf(event: MemoryEvent, map: Map<string, Category>): Category {
  const id = event.primaryCategory ?? event.categories[0];
  return (id && map.get(id)) || FALLBACK_CATEGORY;
}

export function eventHasMedia(event: MemoryEvent, type: 'photo' | 'video' | 'audio' | 'document'): boolean {
  return event.media.some((m) => m.type === type);
}

export function coverMedia(event: MemoryEvent) {
  return (
    event.media.find((m) => m.isCover && (m.type === 'photo' || m.type === 'video')) ??
    event.media.find((m) => m.type === 'photo') ??
    event.media.find((m) => m.type === 'video') ??
    null
  );
}

export function monthLabel(month: number): string {
  return MONTHS_PT[month - 1];
}

export function isActive<T extends { deletedAt?: string | null }>(item: T): boolean {
  return !item.deletedAt;
}
