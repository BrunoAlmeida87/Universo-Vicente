/**
 * Datas de calendário (sem horário e sem fuso).
 *
 * Todas as datas de acontecimentos são tratadas como "datas civis" no formato
 * ISO `AAAA-MM-DD`. Nunca usamos `new Date('2026-01-01')` porque o JavaScript
 * interpreta esse formato como meia-noite UTC — no Brasil (UTC-3) isso vira o
 * dia anterior. Aqui toda a aritmética é feita com inteiros e `Date.UTC`.
 */

export interface CalendarDate {
  y: number;
  m: number; // 1-12
  d: number; // 1-31
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

export function isValidISODate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = ISO_RE.exec(value);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  return y >= 1800 && y <= 2300 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function parseISODate(value: string): CalendarDate {
  const match = ISO_RE.exec(value);
  if (!match) throw new Error(`Data inválida: ${value}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

export function tryParseISODate(value: string | null | undefined): CalendarDate | null {
  return value && isValidISODate(value) ? parseISODate(value) : null;
}

const pad = (n: number, len = 2) => String(n).padStart(len, '0');

export function toISODate(date: CalendarDate): string {
  return `${pad(date.y, 4)}-${pad(date.m)}-${pad(date.d)}`;
}

/** Data local de hoje (do dispositivo), sem conversão para UTC. */
export function todayISO(now: Date = new Date()): string {
  return toISODate({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });
}

/** Converte um objeto Date para a data civil local correspondente. */
export function dateToISO(date: Date): string {
  return todayISO(date);
}

/** Número de dias desde 1970-01-01 (independente de fuso). */
export function toDayNumber(value: string | CalendarDate): number {
  const c = typeof value === 'string' ? parseISODate(value) : value;
  return Math.round(Date.UTC(c.y, c.m - 1, c.d) / DAY_MS);
}

export function fromDayNumber(day: number): string {
  const dt = new Date(day * DAY_MS);
  return toISODate({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() });
}

export function addDays(value: string, days: number): string {
  return fromDayNumber(toDayNumber(value) + days);
}

/** Soma meses mantendo o dia, limitado ao último dia do mês (31/01 + 1 mês = 28 ou 29/02). */
export function addMonths(value: string, months: number): string {
  const c = parseISODate(value);
  const total = c.y * 12 + (c.m - 1) + months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return toISODate({ y, m, d: Math.min(c.d, daysInMonth(y, m)) });
}

export function addYears(value: string, years: number): string {
  return addMonths(value, years * 12);
}

export function diffDays(from: string, to: string): number {
  return toDayNumber(to) - toDayNumber(from);
}

export function compareISO(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function startOfMonth(value: string): string {
  const c = parseISODate(value);
  return toISODate({ y: c.y, m: c.m, d: 1 });
}

export function endOfMonth(value: string): string {
  const c = parseISODate(value);
  return toISODate({ y: c.y, m: c.m, d: daysInMonth(c.y, c.m) });
}

/** Dia da semana (0 = domingo). */
export function weekday(value: string): number {
  return (((toDayNumber(value) + 4) % 7) + 7) % 7; // 1970-01-01 foi quinta-feira (4)
}

export function startOfWeek(value: string, weekStartsOn = 0): string {
  const wd = weekday(value);
  const delta = (wd - weekStartsOn + 7) % 7;
  return addDays(value, -delta);
}

export function monthKey(value: string): string {
  return value.slice(0, 7);
}

export function yearOf(value: string): number {
  return Number(value.slice(0, 4));
}

export function monthOf(value: string): number {
  return Number(value.slice(5, 7));
}

export function dayOf(value: string): number {
  return Number(value.slice(8, 10));
}

export const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export const MONTHS_SHORT_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const WEEKDAYS_PT = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const WEEKDAYS_SHORT_PT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "29 de novembro de 2026" */
export function formatLongDate(value: string): string {
  const c = parseISODate(value);
  return `${c.d} de ${MONTHS_PT[c.m - 1]} de ${c.y}`;
}

/** "29 nov 2026" */
export function formatShortDate(value: string, withYear = true): string {
  const c = parseISODate(value);
  return withYear ? `${c.d} ${MONTHS_SHORT_PT[c.m - 1]} ${c.y}` : `${c.d} ${MONTHS_SHORT_PT[c.m - 1]}`;
}

/** "29/11/2026" */
export function formatNumericDate(value: string): string {
  const c = parseISODate(value);
  return `${pad(c.d)}/${pad(c.m)}/${c.y}`;
}

/** "novembro de 2026" */
export function formatMonthYear(value: string): string {
  const c = parseISODate(value);
  return `${MONTHS_PT[c.m - 1]} de ${c.y}`;
}

export function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1) : text;
}

/** Converte "dd/mm/aaaa", "dd/mm/aa", "aaaa-mm-dd" ou "dd-mm-aaaa" em ISO. */
export function parseFlexibleDate(input: string): string | null {
  const value = input.trim();
  if (isValidISODate(value)) return value;
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(value);
  if (br) {
    let y = Number(br[3]);
    if (y < 100) y += 2000;
    const iso = toISODate({ y, m: Number(br[2]), d: Number(br[1]) });
    return isValidISODate(iso) ? iso : null;
  }
  return null;
}

/** Lista de datas (inclusive) entre duas datas. */
export function eachDay(from: string, to: string): string[] {
  const start = toDayNumber(from);
  const end = toDayNumber(to);
  const out: string[] = [];
  for (let d = start; d <= end; d++) out.push(fromDayNumber(d));
  return out;
}

/** Converte data ISO em timestamp UTC (ms) para escalas de gráficos. */
export function isoToTime(value: string): number {
  return toDayNumber(value) * DAY_MS;
}

export function timeToISO(time: number): string {
  return fromDayNumber(Math.floor(time / DAY_MS));
}

export const DAY_IN_MS = DAY_MS;
