import { describe, expect, it } from 'vitest';
import { csvTemplate, csvToEvents, eventsToCSV, overlayCsvEvents, parseCSV } from './csv';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { makeEvent, makePerson } from '@/test/factories';

const ctx = { categories: DEFAULT_CATEGORIES, people: [makePerson('vovo', 'Cida'), makePerson('pai', 'Rafael')] };

describe('CSV', () => {
  it('analisa aspas, vírgulas e quebras de linha (RFC 4180)', () => {
    expect(parseCSV('a,b\n"x, y","linha 1\nlinha 2"\n"com ""aspas""",z\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'linha 1\nlinha 2'],
      ['com "aspas"', 'z'],
    ]);
  });

  it('detecta ponto e vírgula como separador (Excel em português)', () => {
    expect(parseCSV('\uFEFFtitulo;data\r\nOi, tudo;2025-01-01\r\n')).toEqual([
      ['titulo', 'data'],
      ['Oi, tudo', '2025-01-01'],
    ]);
  });

  it('exporta e reimporta sem perder os campos do CSV', () => {
    const original = [
      makeEvent({
        id: 'e1',
        title: 'Riu, muito',
        date: '2025-02-03',
        categories: ['socioemocional', 'memorias-afetivas'],
        primaryCategory: 'socioemocional',
        people: ['vovo'],
        tags: ['risada', 'sala'],
        isFirstTime: true,
        achievementPhrase: 'riu alto',
        parentNotes: 'Linha 1\nLinha 2',
        location: { name: 'Casa', latitude: -23.5, longitude: -46.6 },
      }),
      makeEvent({ id: 'e2', title: 'Sem data', date: null, datePrecision: 'unknown' }),
      makeEvent({ id: 'e3', title: 'Férias', date: '2025-07-01', datePrecision: 'range', dateEnd: '2025-07-10' }),
    ];
    const { events, errors } = csvToEvents(eventsToCSV(original), ctx);
    expect(errors).toEqual([]);
    expect(events).toHaveLength(3);
    const e1 = events[0];
    expect(e1).toMatchObject({
      id: 'e1',
      title: 'Riu, muito',
      categories: ['socioemocional', 'memorias-afetivas'],
      people: ['vovo'],
      tags: ['risada', 'sala'],
      isFirstTime: true,
      parentNotes: 'Linha 1\nLinha 2',
    });
    expect(e1.location).toEqual({ name: 'Casa', latitude: -23.5, longitude: -46.6 });
    expect(events[1]).toMatchObject({ date: null, datePrecision: 'unknown' });
    expect(events[2]).toMatchObject({ datePrecision: 'range', dateEnd: '2025-07-10' });
  });

  it('protege contra fórmulas de planilha', () => {
    const csv = eventsToCSV([makeEvent({ id: 'x', title: '=HYPERLINK("http://exemplo")' })]);
    expect(csv).toContain(`"'=HYPERLINK(""http://exemplo"")"`);
    expect(csvToEvents(csv, ctx).events[0].title).toBe('=HYPERLINK("http://exemplo")');
  });

  it('aceita cabeçalhos em português, datas brasileiras e nomes no lugar de ids', () => {
    const csv = 'Título;Data;Categorias;Pessoas;Primeira vez\nComeu manga;14/03/2025;Alimentação|Experiências;Cida|Tia Nova;sim\n';
    const res = csvToEvents(csv, ctx);
    expect(res.errors).toEqual([]);
    expect(res.events[0]).toMatchObject({ title: 'Comeu manga', date: '2025-03-14', categories: ['alimentacao', 'experiencias'], isFirstTime: true });
    expect(res.events[0].people).toEqual(['vovo', 'nova:Tia Nova']);
    expect(res.newPeople).toEqual(['Tia Nova']);
  });

  it('relata linhas inválidas sem interromper a importação', () => {
    const res = csvToEvents('title,date\n,2025-01-01\nOk,data ruim\nOutro,2025-01-02\n', ctx);
    expect(res.events.map((e) => e.title)).toEqual(['Ok', 'Outro']);
    expect(res.events[0].date).toBeNull();
    expect(res.errors.map((e) => e.line)).toEqual([2, 3]);
  });

  it('exige a coluna de título', () => {
    expect(csvToEvents('data\n2025-01-01\n', ctx).errors[0].message).toMatch(/title/);
  });

  it('ao reimportar, preserva mídias, relações e histórico do registro existente', () => {
    const existing = makeEvent({ id: 'k', title: 'Antes', media: [{ id: 'm', type: 'photo', blobId: 'b' } as never], relatedEvents: ['z'] });
    const csvRow = csvToEvents(eventsToCSV([{ ...existing, title: 'Depois' }]), ctx).events;
    const [merged] = overlayCsvEvents(csvRow, [existing]);
    expect(merged.title).toBe('Depois');
    expect(merged.media).toHaveLength(1);
    expect(merged.relatedEvents).toEqual(['z']);
    const [same] = overlayCsvEvents(csvToEvents(eventsToCSV([existing]), ctx).events, [existing]);
    expect(same).toBe(existing);
  });

  it('células vazias de importância, primeira vez e origem ficam como não informadas, inclusive na volta', () => {
    const csv = ['title;date;importance;isFirstTime;sourceType', 'Sem detalhes;2025-01-10;;;', 'Com detalhes;2025-01-11;4;não;relato-familiar'].join('\n');
    const { events } = csvToEvents(csv, ctx);
    expect(events[0]).toMatchObject({ importance: null, isFirstTime: null, sourceType: null });
    expect(events[1]).toMatchObject({ importance: 4, isFirstTime: false, sourceType: 'relato-familiar' });
    const back = csvToEvents(eventsToCSV(events), ctx).events;
    expect(back[0]).toMatchObject({ importance: null, isFirstTime: null, sourceType: null });
    expect(back[1]).toMatchObject({ importance: 4, isFirstTime: false, sourceType: 'relato-familiar' });
  });

  it('ao atualizar por id, só as colunas presentes no CSV substituem o que existe', () => {
    const existing = makeEvent({ id: 'ev-1', title: 'Antes', importance: 5, isFirstTime: true, parentNotes: 'nota da família' });
    const res = csvToEvents(['id;title', 'ev-1;Depois'].join('\n'), ctx);
    const [merged] = overlayCsvEvents(res.events, [existing], res.columns);
    expect(merged).toMatchObject({ title: 'Depois', importance: 5, isFirstTime: true, parentNotes: 'nota da família' });
  });

  it('o modelo de CSV é importável', () => {
    const res = csvToEvents(csvTemplate(), ctx);
    expect(res.errors).toEqual([]);
    expect(res.events).toHaveLength(1);
  });

  it('aceita precisão e origem em português e datas só com mês ou ano', () => {
    const csv = [
      'Título;Data;Precisão da data;Tipo de origem',
      'Mês só;06/2025;;Relato da família',
      'Mês ISO;2025-07;;',
      'Ano só;2024;;Observação direta',
      'Aproximada;14/03/2025;aproximada;foto ou vídeo',
      'Mês explícito;2025-08-19;Mês;escola',
      'Sem data;;;',
      'Precisão estranha;2025-09-02;quase;',
    ].join('\n');
    const { events, errors } = csvToEvents(csv, ctx);
    const by = Object.fromEntries(events.map((e) => [e.title, e]));
    expect(by['Mês só']).toMatchObject({ date: '2025-06-01', datePrecision: 'month', sourceType: 'relato-familiar' });
    // Célula vazia = não informado (não vira "outro").
    expect(by['Mês ISO']).toMatchObject({ date: '2025-07-01', datePrecision: 'month', sourceType: null });
    expect(by['Ano só']).toMatchObject({ date: '2024-01-01', datePrecision: 'year', sourceType: 'observacao-direta' });
    expect(by['Aproximada']).toMatchObject({ date: '2025-03-14', datePrecision: 'approximate', sourceType: 'foto-video' });
    expect(by['Mês explícito']).toMatchObject({ date: '2025-08-01', datePrecision: 'month', sourceType: 'relato-escola' });
    expect(by['Sem data']).toMatchObject({ date: null, datePrecision: 'unknown' });
    expect(by['Precisão estranha']).toMatchObject({ date: '2025-09-02', datePrecision: 'exact' });
    expect(errors).toEqual([{ line: 8, message: 'Precisão "quase" não reconhecida — usada a precisão deduzida da data.' }]);
  });
});
