import { describe, expect, it } from 'vitest';
import { makeEvent } from '@/test/factories';
import { measurementDelta, momentAt } from './moments';
import type { GrowthMeasurement, Word } from '@/domain/schema';

const g = (id: string, date: string, weightKg: number | null, lengthCm: number | null = null): GrowthMeasurement => ({
  id,
  date,
  weightKg,
  lengthCm,
  headCm: null,
  measurementMethod: null,
  kind: 'consulta',
  professional: null,
  place: null,
  notes: '',
  eventId: null,
  isDemo: false,
  deletedAt: null,
  createdAt: null,
  updatedAt: null,
});
const w = (id: string, firstConfirmedDate: string | null): Word =>
  ({
    id,
    word: id,
    pronunciation: '',
    kind: 'palavra',
    confirmation: 'confirmada',
    firstAttemptDate: null,
    firstConfirmedDate,
    recordedDate: null,
    meaning: '',
    context: '',
    saidTo: [],
    media: [],
    notes: '',
    isFunny: false,
    eventId: null,
    tags: [],
    isDemo: false,
    deletedAt: null,
    createdAt: null,
    updatedAt: null,
  }) as Word;

describe('momentos', () => {
  const events = [
    makeEvent({ id: 'a', date: '2025-03-01', isFirstTime: true }),
    makeEvent({ id: 'b', date: '2025-03-20' }),
    makeEvent({ id: 'c', date: '2025-05-01' }),
    makeEvent({ id: 'd', date: '2025-03-10', datePrecision: 'year' }),
    makeEvent({ id: 'e', date: '2025-03-12', deletedAt: '2025-04-01T00:00:00.000Z' }),
  ];
  const data = { events, words: [w('x', '2025-03-05'), w('y', '2025-06-01'), w('z', null)], growth: [g('g1', '2025-02-01', 7.5, 65), g('g2', '2025-04-20', 8.1)], stories: [] };

  it('reúne memórias da janela, da mais próxima para a mais distante, e ignora datas só com o ano e excluídas', () => {
    const m = momentAt(data, '2025-03-15', 15);
    expect(m.events.map((e) => e.id)).toEqual(['b', 'a']);
    expect(m.firsts.map((e) => e.id)).toEqual(['a']);
    expect(m.eventsUntil).toBe(2); // a e d (a precisão não importa para o total acumulado)
  });

  it('conta palavras até a data e as novas dentro da janela', () => {
    const m = momentAt(data, '2025-03-15', 15);
    expect(m.wordsUntil).toBe(1);
    expect(m.newWords.map((x) => x.id)).toEqual(['x']);
  });

  it('usa a última medida até a data, por grandeza', () => {
    const m = momentAt(data, '2025-03-15');
    expect(m.weight?.id).toBe('g1');
    expect(m.length?.id).toBe('g1');
    expect(momentAt(data, '2025-05-01').weight?.id).toBe('g2');
    expect(momentAt(data, '2025-01-01').weight).toBeNull();
  });

  it('a janela não passa de hoje', () => {
    const m = momentAt(data, '2025-03-15', 30, '2025-03-18');
    expect(m.to).toBe('2025-03-18');
    expect(m.events.map((e) => e.id)).toEqual(['a']);
  });

  it('diferença entre medidas só quando há duas medidas distintas', () => {
    expect(measurementDelta(data.growth[0], data.growth[1], 'weightKg')).toBe(0.6);
    expect(measurementDelta(data.growth[0], data.growth[0], 'weightKg')).toBeNull();
    expect(measurementDelta(data.growth[0], data.growth[1], 'lengthCm')).toBeNull();
    expect(measurementDelta(null, data.growth[1], 'weightKg')).toBeNull();
  });
});
