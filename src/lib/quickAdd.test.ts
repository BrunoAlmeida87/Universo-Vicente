import { describe, expect, it } from 'vitest';
import { parseQuickEntry } from './quickAdd';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { makePerson } from '@/test/factories';

const ctx = { today: '2026-06-10', childName: 'Vicente', people: [makePerson('vovo-cida', 'Cida', { nickname: 'vovó Cida' })], categories: DEFAULT_CATEGORIES };
const parse = (t: string) => parseQuickEntry(t, ctx).draft;

describe('registro rápido (sugestões locais, sem IA)', () => {
  it('reconhece datas relativas', () => {
    expect(parse('Hoje andou na grama')).toMatchObject({ date: '2026-06-10', datePrecision: 'exact' });
    expect(parse('ontem dormiu cedo')).toMatchObject({ date: '2026-06-09' });
    expect(parse('anteontem tomou banho de mar')).toMatchObject({ date: '2026-06-08' });
    expect(parse('há 3 dias riu alto')).toMatchObject({ date: '2026-06-07', datePrecision: 'exact' });
    expect(parse('há 2 semanas foi ao parque')).toMatchObject({ date: '2026-05-27', datePrecision: 'approximate' });
    expect(parse('mês passado foi à praia')).toMatchObject({ date: '2026-05-01', datePrecision: 'month' });
    expect(parse('ano passado ganhou um livro')).toMatchObject({ date: '2025-01-01', datePrecision: 'year' });
  });

  it('reconhece datas explícitas e nunca sugere data futura para dia/mês sem ano', () => {
    expect(parse('Em 14/03/2026 comeu banana')).toMatchObject({ date: '2026-03-14', datePrecision: 'exact' });
    expect(parse('no dia 25/12 abriu presentes')).toMatchObject({ date: '2025-12-25' });
    expect(parse('em dezembro viu as luzes')).toMatchObject({ date: '2025-12-01', datePrecision: 'month' });
  });

  it('sem data reconhecida, sugere hoje como aproximada (editável)', () => {
    expect(parse('brincou com blocos')).toMatchObject({ date: '2026-06-10', datePrecision: 'approximate' });
  });

  it('sugere categorias, pessoas e primeira vez, e guarda o texto original', () => {
    const d = parse('Hoje o Vicente andou sozinho pela primeira vez com a vovó Cida');
    expect(d.categories).toContain('motricidade-ampla');
    expect(d.people).toEqual(['vovo-cida']);
    expect(d.isFirstTime).toBe(true);
    expect(d.originalReport).toBe('Hoje o Vicente andou sozinho pela primeira vez com a vovó Cida');
    expect(d.title).not.toMatch(/^Hoje/);
  });

  it('não marca primeira vez sem indício no texto', () => {
    expect(parse('comeu banana amassada').isFirstTime).toBe(false);
  });
});
