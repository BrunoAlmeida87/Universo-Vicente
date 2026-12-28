import { describe, expect, it } from 'vitest';
import { EMPTY_WORD_FILTER, filterWords, groupByInitial, initialOf, kindGroupOf, sortAlpha, sortChrono, wordDate, wordsByMonth } from './words';
import type { Word } from '@/domain/schema';

const w = (id: string, word: string, extra: Partial<Word> = {}): Word => ({
  id,
  word,
  pronunciation: '',
  kind: 'palavra',
  confirmation: 'confirmada',
  firstAttemptDate: null,
  firstConfirmedDate: null,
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
  ...extra,
});

describe('dicionário', () => {
  it('ordena alfabeticamente em português, ignorando acentos e maiúsculas', () => {
    const list = [w('1', 'ônibus'), w('2', 'água'), w('3', 'Bola'), w('4', 'avião'), w('5', 'abacate')];
    expect(sortAlpha(list).map((x) => x.word)).toEqual(['abacate', 'água', 'avião', 'Bola', 'ônibus']);
  });

  it('agrupa pela inicial sem acento e manda símbolos para #', () => {
    expect(initialOf('água')).toBe('A');
    expect(initialOf('“cabô!”')).toBe('C');
    expect(initialOf('...')).toBe('#');
    const groups = groupByInitial([w('1', 'ônibus'), w('2', 'água'), w('3', '!!'), w('4', 'au-au')]);
    expect(groups.map((g) => [g.letter, g.words.length])).toEqual([
      ['A', 2],
      ['O', 1],
      ['#', 1],
    ]);
  });

  it('usa a data confirmada e, sem ela, a primeira tentativa; ordem cronológica põe sem data no fim', () => {
    const a = w('a', 'mamã', { firstAttemptDate: '2025-01-10', firstConfirmedDate: '2025-02-01' });
    const b = w('b', 'papá', { firstAttemptDate: '2025-01-20' });
    const c = w('c', 'bola');
    expect(wordDate(a)).toBe('2025-02-01');
    expect(wordDate(b)).toBe('2025-01-20');
    expect(wordDate(c)).toBeNull();
    expect(sortChrono([c, a, b]).map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });

  it('filtra por texto sem acentos, tipo, confirmação, engraçadas e áudio', () => {
    const list = [
      w('1', 'água', { meaning: 'pede para beber', kind: 'palavra' }),
      w('2', 'cabô', { kind: 'expressao', isFunny: true, confirmation: 'provavel' }),
      w('3', 'bababa', { kind: 'balbucio', confirmation: 'incerta', media: [{ type: 'audio' } as Word['media'][number]] }),
      w('4', 'apagada', { deletedAt: '2025-01-01T00:00:00.000Z' }),
    ];
    expect(filterWords(list, EMPTY_WORD_FILTER).map((x) => x.id)).toEqual(['1', '2', '3']);
    expect(filterWords(list, { ...EMPTY_WORD_FILTER, text: 'AGUA' }).map((x) => x.id)).toEqual(['1']);
    expect(filterWords(list, { ...EMPTY_WORD_FILTER, text: 'beber' }).map((x) => x.id)).toEqual(['1']);
    expect(filterWords(list, { ...EMPTY_WORD_FILTER, kinds: ['expressao', 'balbucio'] }).map((x) => x.id)).toEqual(['2', '3']);
    expect(filterWords(list, { ...EMPTY_WORD_FILTER, confirmations: ['incerta'] }).map((x) => x.id)).toEqual(['3']);
    expect(filterWords(list, { ...EMPTY_WORD_FILTER, funnyOnly: true }).map((x) => x.id)).toEqual(['2']);
    expect(filterWords(list, { ...EMPTY_WORD_FILTER, audioOnly: true }).map((x) => x.id)).toEqual(['3']);
  });

  it('agrupa os 7 tipos em 4 grupos para os gráficos', () => {
    expect(kindGroupOf('balbucio')).toBe('sons');
    expect(kindGroupOf('vocalizacao')).toBe('sons');
    expect(kindGroupOf('tentativa')).toBe('imitacao');
    expect(kindGroupOf('palavra')).toBe('palavra');
    expect(kindGroupOf('frase')).toBe('frase');
  });

  it('conta por mês de vida com meses vazios preenchidos e acumulados', () => {
    const birth = '2024-01-15';
    const list = [
      w('1', 'aaa', { kind: 'vocalizacao', firstConfirmedDate: '2024-03-20' }), // 2 meses
      w('2', 'mamã', { firstAttemptDate: '2024-06-01', confirmation: 'provavel' }), // 4 meses
      w('3', 'papá', { firstConfirmedDate: '2024-06-10' }), // 4 meses
      w('4', 'sem data'),
    ];
    const { rows, undated } = wordsByMonth(list, birth);
    expect(undated).toBe(1);
    expect(rows.map((r) => [r.ageMonth, r.total, r.cumulative, r.cumulativeConfirmed])).toEqual([
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      [2, 1, 1, 1],
      [3, 0, 1, 1],
      [4, 2, 3, 2],
    ]);
    expect(rows[4].byGroup).toEqual({ sons: 0, imitacao: 0, palavra: 2, frase: 0 });
  });

  it('sem data de nascimento usa meses do calendário, inclusive na virada do ano', () => {
    const list = [w('1', 'a', { firstConfirmedDate: '2024-11-05' }), w('2', 'b', { firstConfirmedDate: '2025-02-01' })];
    expect(wordsByMonth(list, null).rows.map((r) => [r.key, r.total])).toEqual([
      ['2024-11', 1],
      ['2024-12', 0],
      ['2025-01', 0],
      ['2025-02', 1],
    ]);
  });
});
