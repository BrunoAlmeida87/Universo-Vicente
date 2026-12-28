import { describe, expect, it } from 'vitest';
import { groupByTrack, relationLinks, treeLinks, RELATED_TRACK } from './tree';
import { makeEvent } from '@/test/factories';
import { skillLinkSchema } from '@/domain/schema';

const label = (id: string) => ({ 'motricidade-ampla': 'Motricidade ampla', 'linguagem-expressiva': 'Linguagem expressiva', musicalidade: 'Musicalidade' })[id] ?? null;

const ev = (id: string, date: string | null, categories: string[], relatedEvents: string[] = []) =>
  makeEvent({ id, date, datePrecision: date ? 'exact' : 'unknown', categories, primaryCategory: categories[0], relatedEvents });

describe('árvore de conquistas', () => {
  it('orienta cada relação da memória anterior para a posterior, sem importar quem cita quem', () => {
    const events = [
      ev('sentou', '2025-03-01', ['motricidade-ampla']),
      ev('engatinhou', '2025-05-01', ['motricidade-ampla'], ['sentou']),
      ev('passos', '2025-08-01', ['motricidade-ampla']),
    ];
    // A relação mais antiga cita a mais nova: o sentido continua pela data.
    events[0].relatedEvents = [];
    events[2].relatedEvents = [];
    events[1].relatedEvents = ['sentou', 'passos'];
    const links = relationLinks(events, label);
    expect(links.map((l) => [l.fromEventId, l.toEventId])).toEqual([
      ['sentou', 'engatinhou'],
      ['engatinhou', 'passos'],
    ]);
    expect(new Set(links.map((l) => l.track))).toEqual(new Set(['Motricidade ampla']));
  });

  it('não duplica relações citadas nas duas memórias e ignora relações com memórias ausentes', () => {
    const events = [ev('a', '2025-01-01', ['musicalidade'], ['b', 'fora-do-filtro']), ev('b', '2025-02-01', ['musicalidade'], ['a'])];
    expect(relationLinks(events, label)).toHaveLength(1);
  });

  it('agrupa memórias ligadas entre si numa trilha com a área que mais compartilham', () => {
    const events = [
      ev('m1', '2025-01-10', ['linguagem-expressiva']),
      ev('m2', '2025-02-10', ['musicalidade', 'linguagem-expressiva'], ['m1']),
      ev('m3', '2025-03-10', ['musicalidade'], ['m2']),
      ev('m4', '2025-04-10', ['musicalidade'], ['m3']),
      ev('x1', '2025-01-01', ['desconhecida']),
      ev('x2', '2025-01-02', ['desconhecida'], ['x1']),
    ];
    const tracks = groupByTrack(relationLinks(events, label));
    expect([...tracks.keys()]).toEqual([RELATED_TRACK, 'Musicalidade']);
    expect(tracks.get('Musicalidade')).toHaveLength(3);
  });

  it('memórias sem relação não entram na árvore (nada é inferido)', () => {
    const events = [ev('a', '2025-01-01', ['musicalidade']), ev('b', '2025-01-02', ['musicalidade'])];
    expect(treeLinks(events, [], label)).toEqual([]);
  });

  it('uma ligação criada na árvore prevalece sobre a relação equivalente e pode ser mostrada à parte', () => {
    const events = [ev('a', '2025-01-01', ['musicalidade']), ev('b', '2025-02-01', ['musicalidade'], ['a']), ev('c', '2025-03-01', ['musicalidade'], ['b'])];
    const link = skillLinkSchema.parse({ id: 'lig-1', fromEventId: 'a', toEventId: 'b', track: 'Ritmo' });
    const all = treeLinks(events, [link], label);
    expect(all.map((l) => [l.origin, l.track, l.fromEventId, l.toEventId])).toEqual([
      ['link', 'Ritmo', 'a', 'b'],
      ['relation', 'Musicalidade', 'b', 'c'],
    ]);
    expect(treeLinks(events, [link], label, 'relation').map((l) => l.id)).toEqual(['rel:a>b', 'rel:b>c']);
    expect(treeLinks(events, [link], label, 'link').map((l) => l.id)).toEqual(['lig-1']);
  });

  it('memórias sem data ficam depois das datadas, como na linha do tempo', () => {
    const events = [ev('sem-data', null, ['musicalidade'], ['datada']), ev('datada', '2025-01-01', ['musicalidade'])];
    expect(relationLinks(events, label).map((l) => [l.fromEventId, l.toEventId])).toEqual([['datada', 'sem-data']]);
  });
});
