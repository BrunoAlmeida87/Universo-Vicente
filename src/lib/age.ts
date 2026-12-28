import { addMonths, compareISO, diffDays, isValidISODate, parseISODate, toISODate, daysInMonth } from './dates';

/**
 * Cálculo de idade baseado no calendário real.
 *
 * Regra: a criança completa N meses no dia `nascimento + N meses`; quando esse
 * dia não existe (ex.: nascido em 31/01 → fevereiro), usa-se o último dia do mês.
 * Para quem nasceu em 29/02, em anos não bissextos o aniversário é contado em 28/02.
 */
export interface Age {
  years: number;
  months: number; // 0-11, após os anos completos
  days: number; // dias após o último "mêsversário"
  totalMonths: number;
  totalDays: number;
  beforeBirth: boolean;
}

export function ageAt(birthDate: string, date: string): Age {
  if (!isValidISODate(birthDate) || !isValidISODate(date)) {
    throw new Error('Datas inválidas para cálculo de idade');
  }
  const totalDays = diffDays(birthDate, date);
  if (totalDays < 0) {
    return { years: 0, months: 0, days: 0, totalMonths: 0, totalDays, beforeBirth: true };
  }
  const b = parseISODate(birthDate);
  const d = parseISODate(date);
  let n = (d.y - b.y) * 12 + (d.m - b.m);
  if (compareISO(addMonths(birthDate, n), date) > 0) n -= 1;
  const anchor = addMonths(birthDate, n);
  return {
    years: Math.floor(n / 12),
    months: n % 12,
    days: diffDays(anchor, date),
    totalMonths: n,
    totalDays,
    beforeBirth: false,
  };
}

export function safeAgeAt(birthDate: string | null | undefined, date: string | null | undefined): Age | null {
  if (!birthDate || !date || !isValidISODate(birthDate) || !isValidISODate(date)) return null;
  return ageAt(birthDate, date);
}

const plural = (n: number, singular: string, pluralForm: string) => `${n} ${n === 1 ? singular : pluralForm}`;

function joinParts(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

/** "1 ano, 3 meses e 12 dias" */
export function formatAgeLong(age: Age): string {
  if (age.beforeBirth) return 'antes do nascimento';
  if (age.totalDays === 0) return 'dia do nascimento';
  const parts: string[] = [];
  if (age.years) parts.push(plural(age.years, 'ano', 'anos'));
  if (age.months) parts.push(plural(age.months, 'mês', 'meses'));
  if (age.days) parts.push(plural(age.days, 'dia', 'dias'));
  return joinParts(parts);
}

/** Rótulo para cards: "12 dias", "4 meses", "1 ano e 3 meses", "5 anos". */
export function formatAgeLabel(age: Age): string {
  if (age.beforeBirth) return 'antes do nascimento';
  if (age.totalDays === 0) return 'dia do nascimento';
  if (age.totalMonths === 0) return plural(age.totalDays, 'dia', 'dias');
  if (age.years === 0) {
    return age.days && age.totalMonths < 3 ? `${plural(age.months, 'mês', 'meses')} e ${plural(age.days, 'dia', 'dias')}` : plural(age.months, 'mês', 'meses');
  }
  if (age.months === 0) return plural(age.years, 'ano', 'anos');
  return `${plural(age.years, 'ano', 'anos')} e ${plural(age.months, 'mês', 'meses')}`;
}

/** Formato compacto: "12d", "4m", "1a 3m". */
export function formatAgeShort(age: Age): string {
  if (age.beforeBirth) return 'pré';
  if (age.totalMonths === 0) return `${age.totalDays}d`;
  if (age.years === 0) return `${age.months}m`;
  return age.months ? `${age.years}a ${age.months}m` : `${age.years}a`;
}

/** Formata uma idade expressa em meses: 18 → "1 ano e 6 meses". */
export function formatMonthsAsAge(totalMonths: number): string {
  if (totalMonths <= 0) return 'nascimento';
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (!years) return plural(months, 'mês', 'meses');
  if (!months) return plural(years, 'ano', 'anos');
  return `${plural(years, 'ano', 'anos')} e ${plural(months, 'mês', 'meses')}`;
}

export function formatMonthsShort(totalMonths: number): string {
  if (totalMonths <= 0) return '0';
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (!years) return `${months}m`;
  return months ? `${years}a${months}m` : `${years}a`;
}

/** Data em que a criança completa determinada idade. */
export function dateAtAge(birthDate: string, years: number, months = 0, days = 0): string {
  const base = addMonths(birthDate, years * 12 + months);
  if (!days) return base;
  const c = parseISODate(base);
  const dt = new Date(Date.UTC(c.y, c.m - 1, c.d + days));
  return toISODate({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() });
}

export interface BirthdayInfo {
  date: string;
  turning: number;
  daysUntil: number;
}

/** Próximo aniversário a partir de hoje (inclusive). `turning` é a idade que será completada. */
export function nextBirthday(birthDate: string, today: string): BirthdayInfo | null {
  if (!isValidISODate(birthDate) || !isValidISODate(today)) return null;
  const b = parseISODate(birthDate);
  const t = parseISODate(today);
  for (const y of [t.y, t.y + 1]) {
    const d = Math.min(b.d, daysInMonth(y, b.m));
    const candidate = toISODate({ y, m: b.m, d });
    if (compareISO(candidate, today) >= 0) {
      const turning = y - b.y;
      if (turning < 0) continue;
      return { date: candidate, turning, daysUntil: diffDays(today, candidate) };
    }
  }
  return null;
}

/** Aniversário anual de uma data parcial "MM-DD" ou "AAAA-MM-DD" (pessoas). */
export function nextAnnualDate(monthDay: string, today: string): { date: string; daysUntil: number; year: number | null } | null {
  const full = /^(\d{4})-(\d{2})-(\d{2})$/.exec(monthDay);
  const partial = /^(\d{2})-(\d{2})$/.exec(monthDay);
  const m = Number(full ? full[2] : partial?.[1]);
  const d = Number(full ? full[3] : partial?.[2]);
  const year = full ? Number(full[1]) : null;
  if (!m || !d || m > 12) return null;
  const t = parseISODate(today);
  for (const y of [t.y, t.y + 1]) {
    const candidate = toISODate({ y, m, d: Math.min(d, daysInMonth(y, m)) });
    if (compareISO(candidate, today) >= 0) return { date: candidate, daysUntil: diffDays(today, candidate), year };
  }
  return null;
}

/** Faixas de idade para capítulos do livro e agrupamentos. Os títulos não supõem marcos de desenvolvimento. */
export interface AgeBand {
  id: string;
  label: string;
  title: string;
  fromMonths: number;
  toMonths: number; // exclusivo
}

export function ageBands(maxMonths: number): AgeBand[] {
  const bands: AgeBand[] = [
    { id: '0-3', label: '0 a 3 meses', title: 'Recém-chegado ao universo', fromMonths: 0, toMonths: 3 },
    { id: '3-6', label: '3 a 6 meses', title: 'Os primeiros meses aqui', fromMonths: 3, toMonths: 6 },
    { id: '6-9', label: '6 a 9 meses', title: 'Metade do primeiro ano', fromMonths: 6, toMonths: 9 },
    { id: '9-12', label: '9 a 12 meses', title: 'Rumo ao primeiro aniversário', fromMonths: 9, toMonths: 12 },
    { id: '12-18', label: '1 ano a 1 ano e meio', title: 'Depois do primeiro aniversário', fromMonths: 12, toMonths: 18 },
    { id: '18-24', label: '1 ano e meio a 2 anos', title: 'Rumo aos dois anos', fromMonths: 18, toMonths: 24 },
  ];
  for (let y = 2; y * 12 <= Math.max(maxMonths, 24); y++) {
    bands.push({
      id: `${y}a`,
      label: `${y} anos`,
      title: y < 6 ? `O universo aos ${y} anos` : `Capítulo dos ${y} anos`,
      fromMonths: y * 12,
      toMonths: (y + 1) * 12,
    });
  }
  return bands;
}
