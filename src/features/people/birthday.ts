import { nextAnnualDate } from '@/lib/age';
import { MONTHS_PT } from '@/lib/dates';
import type { Person } from '@/domain/schema';

/** Texto do próximo aniversário ("18 de março · em 80 dias") e a distância em dias. */
export function birthdayText(p: Person, today: string): { label: string; days: number } | null {
  if (!p.birthday) return null;
  const next = nextAnnualDate(p.birthday, today);
  if (!next) return null;
  const md = p.birthday.slice(-5);
  const base = `${Number(md.slice(3))} de ${MONTHS_PT[Number(md.slice(0, 2)) - 1]}`;
  return { label: next.daysUntil === 0 ? `${base} · hoje` : next.daysUntil === 1 ? `${base} · amanhã` : `${base} · em ${next.daysUntil} dias`, days: next.daysUntil };
}
