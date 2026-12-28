/** Desempenho com 10.000 acontecimentos (os limites são folgados para rodar em CI). */
import { describe, expect, it } from 'vitest';
import { applyFilter, buildSearchIndex, computeFacets, emptyFilter } from '@/lib/filters';
import { buildRows } from '@/features/timeline/VerticalTimeline';
import { layoutConstellations } from '@/features/timeline/ConstellationView';
import { countByCategory, countByMonth } from '@/lib/stats';
import { eventsToCSV, csvToEvents } from '@/services/csv';
import { analyzeImport } from '@/services/backup';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { emptyDataset } from '@/domain/schema';
import { generateEvents, makePerson } from '@/test/factories';

const N = 10_000;
const events = generateEvents(N);
const people = [makePerson('p-a', 'Pessoa A'), makePerson('p-b', 'Pessoa B')];

function time<T>(fn: () => T): [T, number] {
  const t = performance.now();
  const out = fn();
  return [out, performance.now() - t];
}

describe(`desempenho com ${N} acontecimentos`, () => {
  it('indexa, filtra e calcula contadores rapidamente', () => {
    const [index, tIndex] = time(() => buildSearchIndex(events, people, DEFAULT_CATEGORIES));
    const ctx = { birthDate: '2021-01-01', searchIndex: index };
    const filter = { ...emptyFilter(), text: 'balanco', categories: ['cognicao', 'saude'], firstTime: 'yes' as const };
    const [filtered, tFilter] = time(() => applyFilter(events, filter, ctx));
    const [, tFacets] = time(() => computeFacets(events, filter, ctx, { categories: DEFAULT_CATEGORIES, people }));
    expect(filtered.length).toBeGreaterThan(0);
    expect(tIndex).toBeLessThan(1500);
    expect(tFilter).toBeLessThan(300);
    expect(tFacets).toBeLessThan(1500);
  });

  it('monta linhas do tempo, constelações e estatísticas', () => {
    const [rows, tRows] = time(() => buildRows(events, 'desc', new Set()));
    const [stars, tStars] = time(() => layoutConstellations(events, DEFAULT_CATEGORIES));
    const [, tStats] = time(() => [countByMonth(events), countByCategory(events, DEFAULT_CATEGORIES)]);
    expect(rows.filter((r) => r.kind === 'event')).toHaveLength(N);
    expect(stars.stars.length).toBeGreaterThan(N * 0.95);
    expect(tRows).toBeLessThan(1500);
    expect(tStars).toBeLessThan(2000);
    expect(tStats).toBeLessThan(1000);
  });

  it('exporta, importa e analisa duplicados', () => {
    const [csv, tExport] = time(() => eventsToCSV(events));
    const [res, tImport] = time(() => csvToEvents(csv, { categories: DEFAULT_CATEGORIES, people }));
    expect(res.errors).toEqual([]);
    expect(res.events).toHaveLength(N);
    const current = emptyDataset();
    current.events = events;
    const incoming = emptyDataset();
    incoming.events = res.events;
    const [plan, tPlan] = time(() => analyzeImport(current, incoming));
    expect(plan.collections.events.incoming).toBe(N);
    expect(tExport).toBeLessThan(2000);
    expect(tImport).toBeLessThan(5000);
    expect(tPlan).toBeLessThan(5000);
  });
});
