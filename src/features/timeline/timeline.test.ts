import { describe, expect, it } from 'vitest';
import { assignLanes, clusterOverflow, dateTicks, nearestPreset } from './timeScale';
import { buildRows } from './VerticalTimeline';
import { buildBook } from './MemoryBook';
import { layoutConstellations } from './ConstellationView';
import { timelineDomain } from './HorizontalTimeline';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { isoToTime } from '@/lib/dates';
import { generateEvents, makeEvent } from '@/test/factories';

describe('escala e faixas', () => {
  it('distribui itens sobrepostos em faixas e sinaliza excesso', () => {
    const lanes = assignLanes(
      [
        { x: 0, width: 50 },
        { x: 10, width: 50 },
        { x: 70, width: 20 },
        { x: 20, width: 10 },
      ],
      2,
    );
    expect(lanes).toEqual([0, 1, 0, -1]);
  });

  it('agrupa itens próximos', () => {
    const clusters = clusterOverflow(
      [
        { x: 0, time: 0, item: 'a' },
        { x: 5, time: 1, item: 'b' },
        { x: 100, time: 2, item: 'c' },
      ],
      10,
    );
    expect(clusters.map((c) => c.items.length)).toEqual([2, 1]);
  });

  it('gera marcas de eixo ordenadas e escolhe o zoom mais próximo', () => {
    const ticks = dateTicks(isoToTime('2025-01-01'), isoToTime('2026-01-01'), 12);
    expect(ticks.length).toBeGreaterThan(3);
    for (let i = 1; i < ticks.length; i++) expect(ticks[i].time).toBeGreaterThan(ticks[i - 1].time);
    expect(nearestPreset(9)).toBe('dia');
    expect(nearestPreset(1500)).toBe('ano');
  });

  it('o domínio inclui nascimento e hoje', () => {
    const [a, b] = timelineDomain([makeEvent({ id: 'x', date: '2025-06-01' })], '2025-01-01', '2026-01-01');
    expect(a).toBeLessThanOrEqual(isoToTime('2025-01-01'));
    expect(b).toBeGreaterThanOrEqual(isoToTime('2026-01-01'));
  });
});

describe('linha do tempo vertical', () => {
  const events = [
    makeEvent({ id: 'b', date: '2025-02-10' }),
    makeEvent({ id: 'a', date: '2025-01-05' }),
    makeEvent({ id: 'c', date: '2026-01-01' }),
    makeEvent({ id: 'u', date: null, datePrecision: 'unknown' }),
  ];
  it('agrupa por ano e mês, em ordem, com os sem data ao final', () => {
    const rows = buildRows(events, 'asc', new Set());
    const seq = rows.map((r) => (r.kind === 'event' ? r.event.id : r.kind === 'year' ? `Y${r.year ?? '-'}` : 'M'));
    expect(seq).toEqual(['Y2025', 'M', 'a', 'M', 'b', 'Y2026', 'M', 'c', 'Y-', 'u']);
    const desc = buildRows(events, 'desc', new Set())
      .filter((r) => r.kind === 'event')
      .map((r) => (r.kind === 'event' ? r.event.id : ''));
    expect(desc.slice(0, 3)).toEqual(['c', 'b', 'a']);
  });
  it('recolhe anos', () => {
    const rows = buildRows(events, 'asc', new Set(['y:2025']));
    expect(rows.filter((r) => r.kind === 'event').map((r) => (r.kind === 'event' ? r.event.id : ''))).toEqual(['c', 'u']);
  });
});

describe('livro de memórias', () => {
  it('cada memória aparece exatamente uma vez, em capítulos por idade', () => {
    const events = generateEvents(120, '2025-01-01');
    const { pages, chapters } = buildBook(events, '2025-01-01');
    const shown = pages.flatMap((p) => (p.kind === 'events' ? p.events.map((e) => e.id) : []));
    expect(shown.sort()).toEqual(events.map((e) => e.id).sort());
    expect(pages[0].kind).toBe('cover');
    expect(pages.at(-1)?.kind).toBe('end');
    expect(chapters.length).toBeGreaterThan(2);
  });
});

describe('constelações', () => {
  it('posiciona uma estrela por acontecimento datado, de forma determinística', () => {
    const events = generateEvents(300);
    const a = layoutConstellations(events, DEFAULT_CATEGORIES);
    const b = layoutConstellations(events, DEFAULT_CATEGORIES);
    expect(a.stars.length).toBe(events.filter((e) => e.date).length);
    expect(a.stars.map((s) => [s.x, s.y])).toEqual(b.stars.map((s) => [s.x, s.y]));
    for (const s of a.stars) {
      expect(Number.isFinite(s.x) && Number.isFinite(s.y)).toBe(true);
    }
  });
});
