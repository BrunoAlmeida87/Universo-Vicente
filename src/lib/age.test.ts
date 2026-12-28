import { describe, expect, it } from 'vitest';
import { ageAt, ageBands, dateAtAge, formatAgeLabel, formatAgeLong, nextAnnualDate, nextBirthday, safeAgeAt } from './age';

describe('idade', () => {
  it('calcula anos, meses e dias completos', () => {
    const a = ageAt('2025-02-22', '2026-12-28');
    expect(a).toMatchObject({ years: 1, months: 10, days: 6, totalMonths: 22, beforeBirth: false });
    expect(a.totalDays).toBe(674);
  });

  it('conta o mês só quando o dia é alcançado', () => {
    expect(ageAt('2025-01-15', '2025-02-14').totalMonths).toBe(0);
    expect(ageAt('2025-01-15', '2025-02-15').totalMonths).toBe(1);
  });

  it('trata nascimentos no fim do mês', () => {
    // Nascido em 31/01: o "mêsversário" de fevereiro é no último dia do mês.
    expect(ageAt('2025-01-31', '2025-02-27').totalMonths).toBe(0);
    expect(ageAt('2025-01-31', '2025-02-28')).toMatchObject({ totalMonths: 1, days: 0 });
    expect(ageAt('2025-01-31', '2025-03-30').totalMonths).toBe(1);
    expect(ageAt('2025-01-31', '2025-03-31')).toMatchObject({ totalMonths: 2, days: 0 });
  });

  it('trata quem nasceu em 29 de fevereiro', () => {
    expect(ageAt('2024-02-29', '2025-02-27').years).toBe(0);
    expect(ageAt('2024-02-29', '2025-02-28')).toMatchObject({ years: 1, months: 0, days: 0 });
    expect(ageAt('2024-02-29', '2028-02-29')).toMatchObject({ years: 4, months: 0, days: 0 });
    expect(nextBirthday('2024-02-29', '2025-01-10')?.date).toBe('2025-02-28');
    expect(nextBirthday('2024-02-29', '2027-03-01')?.date).toBe('2028-02-29');
  });

  it('marca acontecimentos anteriores ao nascimento', () => {
    expect(ageAt('2025-02-22', '2024-09-25')).toMatchObject({ beforeBirth: true, totalMonths: 0 });
    expect(ageAt('2025-02-22', '2024-09-25').totalDays).toBeLessThan(0);
  });

  it('não calcula idade sem data de nascimento ou com datas inválidas', () => {
    expect(safeAgeAt(null, '2025-01-01')).toBeNull();
    expect(safeAgeAt('2025-01-01', null)).toBeNull();
    expect(safeAgeAt('2025-02-30', '2025-03-01')).toBeNull();
    expect(() => ageAt('x', '2025-01-01')).toThrow();
  });

  it('formata em português', () => {
    expect(formatAgeLong(ageAt('2025-02-22', '2026-03-05'))).toBe('1 ano e 11 dias');
    expect(formatAgeLong(ageAt('2025-02-22', '2025-02-23'))).toBe('1 dia');
    expect(formatAgeLabel(ageAt('2025-02-22', '2025-02-22'))).toMatch(/nascimento/);
  });

  it('calcula datas a partir de uma idade', () => {
    expect(dateAtAge('2025-02-22', 1)).toBe('2026-02-22');
    expect(dateAtAge('2025-01-31', 0, 1)).toBe('2025-02-28');
  });

  it('encontra o próximo aniversário anual (MM-DD ou AAAA-MM-DD)', () => {
    expect(nextAnnualDate('12-30', '2026-12-28')).toMatchObject({ date: '2026-12-30', daysUntil: 2 });
    expect(nextAnnualDate('1990-01-05', '2026-12-28')).toMatchObject({ date: '2027-01-05', year: 1990 });
  });

  it('divide a vida em faixas sem sobreposição', () => {
    const bands = ageBands(30);
    expect(bands.length).toBeGreaterThan(3);
    for (let i = 1; i < bands.length; i++) expect(bands[i].fromMonths).toBe(bands[i - 1].toMonths);
  });
});
