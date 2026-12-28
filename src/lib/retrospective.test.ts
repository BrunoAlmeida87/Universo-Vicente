import { describe, expect, it } from 'vitest';
import { makeEvent, makePerson } from '@/test/factories';
import { availablePeriods, buildRetrospective, parsePeriodKey, periodKey, periodRange } from './retrospective';
import { DEFAULT_CATEGORIES } from '@/domain/categories';

const categories = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
const people = [makePerson('mae', 'Helena'), makePerson('pai', 'Rafael')];

describe('retrospectiva', () => {
  it('ano de vida começa no aniversário e termina na véspera do seguinte, inclusive em 29/02', () => {
    expect(periodRange({ kind: 'vida', n: 1 }, '2024-02-29')).toEqual({ from: '2024-02-29', to: '2025-02-27' });
    expect(periodRange({ kind: 'vida', n: 2 }, '2024-02-29')).toEqual({ from: '2025-02-28', to: '2026-02-27' });
    expect(periodRange({ kind: 'vida', n: 1 }, null)).toBeNull();
    expect(periodRange({ kind: 'ano', year: 2025 }, null)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  });

  it('resume só o período e nunca passa de hoje', () => {
    const events = [
      makeEvent({ id: 'a', date: '2025-01-10', isFirstTime: true, importance: 5, people: ['mae'], categories: ['linguagem'], primaryCategory: 'linguagem' }),
      makeEvent({ id: 'b', date: '2025-03-01', isFirstTime: true, importance: 3, people: ['mae', 'pai'] }),
      makeEvent({ id: 'c', date: '2025-07-01', people: ['fantasma'] }),
      makeEvent({ id: 'd', date: '2024-12-31' }),
      makeEvent({ id: 'e', date: '2025-05-01', deletedAt: '2025-05-02T00:00:00.000Z' }),
    ];
    const r = buildRetrospective({ events, words: [], growth: [], stories: [], people, categories }, { kind: 'ano', year: 2025 }, '2024-06-01', 'Vicente', '2025-06-15')!;
    expect(r.to).toBe('2025-06-15');
    expect(r.events.map((e) => e.id)).toEqual(['a', 'b']);
    expect(r.highlights.map((e) => e.id)).toEqual(['a', 'b']);
    expect(r.topPeople.map((p) => [p.person.id, p.count])).toEqual([
      ['mae', 2],
      ['pai', 1],
    ]);
    expect(r.months.map((m) => m.key)).toEqual(['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06']);
    expect(r.peopleCount).toBe(2);
    expect(r.title).toBe('Vicente em 2025');
    expect(r.growth).toBeNull();
  });

  it('lista anos civis e anos de vida já iniciados', () => {
    const p = availablePeriods([makeEvent({ id: 'a', date: '2023-05-01' })], '2024-06-01', '2025-07-01');
    expect(p.map(periodKey)).toEqual(['2025', '2024', '2023', 'vida-2', 'vida-1']);
    expect(availablePeriods([], null, '2025-01-01').map(periodKey)).toEqual([]);
  });

  it('chaves de período', () => {
    expect(parsePeriodKey('2025')).toEqual({ kind: 'ano', year: 2025 });
    expect(parsePeriodKey('vida-3')).toEqual({ kind: 'vida', n: 3 });
    expect(parsePeriodKey('vida-0')).toBeNull();
    expect(parsePeriodKey('x')).toBeNull();
  });
});
