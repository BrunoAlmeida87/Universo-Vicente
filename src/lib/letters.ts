/**
 * Cartas para o futuro. "Selada" é um combinado da família, não uma proteção
 * criptográfica extra: o conteúdo fica no mesmo cofre das outras memórias.
 */
import { dateAtAge } from './age';
import { diffDays } from './dates';
import type { Letter } from '@/domain/schema';

export type LetterState = 'selada' | 'pronta' | 'aberta';

export interface LetterInfo {
  state: LetterState;
  /** Data de abertura (fixa ou calculada pela idade). null quando não há data ou falta o nascimento. */
  deliverDate: string | null;
  /** Dias até a abertura (negativo se já passou). */
  daysUntil: number | null;
  /** A idade foi definida, mas sem data de nascimento não dá para calcular a data. */
  missingBirth: boolean;
}

export function letterDeliverDate(letter: Pick<Letter, 'deliverAt' | 'deliverAtAge'>, birthDate: string | null): string | null {
  if (letter.deliverAt) return letter.deliverAt;
  if (letter.deliverAtAge && birthDate) return dateAtAge(birthDate, letter.deliverAtAge.years, letter.deliverAtAge.months ?? 0);
  return null;
}

export function letterInfo(letter: Letter, birthDate: string | null, today: string): LetterInfo {
  const deliverDate = letterDeliverDate(letter, birthDate);
  const daysUntil = deliverDate ? diffDays(today, deliverDate) : null;
  const missingBirth = !letter.deliverAt && !!letter.deliverAtAge && !birthDate;
  const state: LetterState = !letter.sealed ? 'aberta' : daysUntil !== null && daysUntil <= 0 ? 'pronta' : 'selada';
  return { state, deliverDate, daysUntil, missingBirth };
}

export function formatCountdown(days: number): string {
  if (days <= 0) return 'já pode ser aberta';
  if (days === 1) return 'abre amanhã';
  if (days < 60) return `abre em ${days} dias`;
  const months = Math.round(days / 30.4375);
  if (months < 24) return `abre em cerca de ${months} meses`;
  const years = Math.floor(days / 365.25);
  const rest = Math.round((days - years * 365.25) / 30.4375);
  return `abre em cerca de ${years} anos${rest >= 1 && rest < 12 ? ` e ${rest} ${rest === 1 ? 'mês' : 'meses'}` : ''}`;
}

/** Ordena: prontas primeiro, depois seladas pela data mais próxima, depois abertas pela escrita mais recente. */
export function sortLetters<T extends { letter: Letter; info: LetterInfo }>(items: T[]): T[] {
  const rank = { pronta: 0, selada: 1, aberta: 2 } as const;
  return [...items].sort(
    (a, b) =>
      rank[a.info.state] - rank[b.info.state] ||
      (a.info.state === 'selada' ? (a.info.daysUntil ?? Infinity) - (b.info.daysUntil ?? Infinity) : 0) ||
      b.letter.writtenAt.localeCompare(a.letter.writtenAt),
  );
}
