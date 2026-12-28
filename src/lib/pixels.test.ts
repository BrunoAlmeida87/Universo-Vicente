import { describe, expect, it } from 'vitest';
import { makeEvent } from '@/test/factories';
import { heatBucket, isoOf, pixelYear } from './pixels';

describe('meu ano em pixels', () => {
  const events = [
    makeEvent({ id: 'a', date: '2025-03-01', categories: ['linguagem'], importance: 2 }),
    makeEvent({ id: 'b', date: '2025-03-01', categories: ['motricidade'], importance: 5, isFirstTime: true }),
    makeEvent({ id: 'c', date: '2025-03-02', categories: ['alimentacao'] }),
    makeEvent({ id: 'd', date: '2025-03-03', categories: [] }),
    makeEvent({ id: 'e', date: '2025-03-10', datePrecision: 'month' }),
    makeEvent({ id: 'f', date: '2024-12-31' }),
    makeEvent({ id: 'g', date: '2025-12-31', datePrecision: 'approximate' }),
  ];
  const y = pixelYear(events, 2025);

  it('agrupa por dia e escolhe a categoria da memória mais marcante', () => {
    expect(y.days.get('2025-03-01')?.events.map((e) => e.id)).toEqual(['a', 'b']);
    expect(y.days.get('2025-03-01')?.dominantCategory).toBe('motricidade');
    expect(y.days.get('2025-03-01')?.hasFirst).toBe(true);
    expect(y.days.get('2025-03-03')?.dominantCategory).toBe('sem-categoria');
  });

  it('separa memórias sem dia exato e ignora outros anos', () => {
    expect(y.withoutDay).toBe(1);
    expect(y.days.has('2024-12-31')).toBe(false);
    expect(y.daysWithRecords).toBe(4);
  });

  it('totais por mês e maior sequência de dias seguidos', () => {
    expect(y.months[2]).toEqual({ month: 3, daysWithRecords: 3, records: 4, firsts: 1 });
    expect(y.longestStreak).toEqual({ length: 3, from: '2025-03-01', to: '2025-03-03' });
  });

  it('faixas de quantidade e datas inexistentes', () => {
    expect([0, 1, 2, 3, 4, 5, 7, 8, 30].map(heatBucket)).toEqual([-1, 0, 1, 2, 2, 3, 3, 4, 4]);
    expect(isoOf(2025, 2, 29)).toBeNull();
    expect(isoOf(2024, 2, 29)).toBe('2024-02-29');
  });
});
