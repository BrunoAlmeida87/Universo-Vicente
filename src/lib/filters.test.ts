import { describe, expect, it } from 'vitest';
import { applyFilter, buildSearchIndex, coerceFilter, computeFacets, countActiveFilters, emptyFilter, filterChips, type FilterState } from './filters';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { makeEvent, makePerson } from '@/test/factories';

const people = [makePerson('vovo', 'Cida', { nickname: 'Vovó Cida' }), makePerson('pai', 'Rafael')];
const events = [
  makeEvent({
    id: 'a',
    title: 'Primeira ida à praia',
    date: '2025-01-10',
    categories: ['experiencias', 'memorias-afetivas'],
    people: ['vovo'],
    isFirstTime: true,
    tags: ['praia'],
  }),
  makeEvent({ id: 'b', title: 'Comeu abóbora', date: '2025-03-05', categories: ['alimentacao'], people: ['pai'], importance: 5 }),
  makeEvent({ id: 'c', title: 'Andou sozinho', date: '2026-02-01', categories: ['motricidade-ampla', 'autonomia'], people: ['vovo', 'pai'], isFirstTime: true, isFavorite: true }),
  makeEvent({ id: 'd', title: 'Sem data', date: null, datePrecision: 'unknown', categories: ['memorias-afetivas'] }),
];
const ctx = { birthDate: '2024-12-01', searchIndex: buildSearchIndex(events, people, DEFAULT_CATEGORIES) };
const run = (patch: Partial<FilterState>) => applyFilter(events, { ...emptyFilter(), ...patch }, ctx).map((e) => e.id);

describe('filtros', () => {
  it('sem filtros devolve tudo', () => {
    expect(run({})).toEqual(['a', 'b', 'c', 'd']);
    expect(countActiveFilters(emptyFilter())).toBe(0);
  });

  it('busca sem diferenciar acentos e maiúsculas, inclusive em nomes de pessoas', () => {
    expect(run({ text: 'ABOBORA' })).toEqual(['b']);
    expect(run({ text: 'praía' })).toEqual(['a']);
    expect(run({ text: 'vovo' })).toEqual(['a', 'c']);
  });

  it('combina valores do mesmo grupo com OU ou E', () => {
    expect(run({ categories: ['memorias-afetivas', 'alimentacao'] })).toEqual(['a', 'b', 'd']);
    expect(run({ people: ['vovo', 'pai'], peopleMode: 'and' })).toEqual(['c']);
    expect(run({ people: ['vovo', 'pai'], peopleMode: 'or' })).toEqual(['a', 'b', 'c']);
  });

  it('combina grupos diferentes com E ou OU', () => {
    expect(run({ firstTime: 'yes', people: ['pai'] })).toEqual(['c']);
    expect(run({ firstTime: 'yes', people: ['pai'], combinator: 'or' })).toEqual(['a', 'b', 'c']);
  });

  it('filtra por período, ano, mês e idade', () => {
    expect(run({ dateFrom: '2025-02-01', dateTo: '2025-12-31' })).toEqual(['b']);
    expect(run({ years: [2026] })).toEqual(['c']);
    expect(run({ months: [1] })).toEqual(['a']);
    expect(run({ ageYears: [1] })).toEqual(['c']);
    expect(run({ ageMonthsFrom: 0, ageMonthsTo: 4 })).toEqual(['a', 'b']);
  });

  it('filtra por marcadores e precisão da data', () => {
    expect(run({ favorite: 'yes' })).toEqual(['c']);
    expect(run({ firstTime: 'no' })).toEqual(['b', 'd']);
    expect(run({ precisions: ['unknown'] })).toEqual(['d']);
    expect(run({ importance: [5] })).toEqual(['b']);
  });

  it('calcula contadores cruzados: cada grupo considera os demais filtros', () => {
    const filter = { ...emptyFilter(), people: ['pai'] };
    const facets = computeFacets(events, filter, ctx, { categories: DEFAULT_CATEGORIES, people });
    const cat = (id: string) => facets.categories.find((c) => c.value === id)?.count ?? 0;
    expect(cat('alimentacao')).toBe(1);
    expect(cat('memorias-afetivas')).toBe(0);
    // O próprio grupo "pessoas" ignora a seleção atual, para permitir trocar de opção.
    expect(facets.people.find((p) => p.value === 'vovo')?.count).toBe(2);
    expect(facets.flags.firstTime.yes).toBe(1);
  });

  it('gera chips legíveis', () => {
    const chips = filterChips({ ...emptyFilter(), categories: ['alimentacao'], people: ['vovo'], firstTime: 'yes' }, { categories: DEFAULT_CATEGORIES, people });
    expect(chips.map((c) => c.label).join(' | ')).toMatch(/Alimentação/);
    expect(chips.map((c) => c.label).join(' | ')).toMatch(/Cida/);
  });

  it('normaliza filtros salvos antigos ou incompletos', () => {
    const f = coerceFilter({ categories: ['sono'], text: 42, unknown: true, combinator: 'or' });
    expect(f.categories).toEqual(['sono']);
    expect(f.text).toBe('');
    expect(f.combinator).toBe('or');
    expect(coerceFilter(null)).toEqual(emptyFilter());
  });
});
