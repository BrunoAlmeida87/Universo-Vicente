import { describe, expect, it } from 'vitest';
import { addDays, addMonths, addYears, diffDays, endOfMonth, isLeapYear, isValidISODate, isoToTime, parseFlexibleDate, startOfWeek, timeToISO, todayISO, weekday } from './dates';

describe('datas civis', () => {
  it('valida datas reais, inclusive anos bissextos', () => {
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2023-02-29')).toBe(false);
    expect(isValidISODate('1900-02-29')).toBe(false);
    expect(isValidISODate('2000-02-29')).toBe(true);
    expect(isValidISODate('2025-13-01')).toBe(false);
    expect(isValidISODate('2025-04-31')).toBe(false);
    expect(isValidISODate('25-04-01')).toBe(false);
    expect(isValidISODate(null)).toBe(false);
  });

  it('identifica anos bissextos', () => {
    expect([1900, 2000, 2023, 2024, 2100].map(isLeapYear)).toEqual([false, true, false, true, false]);
  });

  it('soma meses com ajuste ao fim do mês', () => {
    expect(addMonths('2025-01-31', 1)).toBe('2025-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2025-03-31', -1)).toBe('2025-02-28');
    expect(addMonths('2025-11-15', 3)).toBe('2026-02-15');
    expect(addYears('2024-02-29', 1)).toBe('2025-02-28');
  });

  it('calcula diferenças em dias sem sofrer com horário de verão', () => {
    // O Brasil teve horário de verão até 2019 (início em 04/11/2018 em São Paulo).
    expect(diffDays('2018-11-03', '2018-11-05')).toBe(2);
    expect(diffDays('2019-02-16', '2019-02-18')).toBe(2);
    expect(addDays('2018-11-03', 1)).toBe('2018-11-04');
    expect(addDays('2018-11-04', 1)).toBe('2018-11-05');
    expect(diffDays('2024-01-01', '2025-01-01')).toBe(366);
    expect(diffDays('2025-01-01', '2024-01-01')).toBe(-366);
  });

  it('converte para tempo e volta sem perder o dia', () => {
    for (const d of ['1970-01-01', '2018-11-04', '2024-02-29', '2099-12-31']) expect(timeToISO(isoToTime(d))).toBe(d);
  });

  it('usa a data local do aparelho para "hoje"', () => {
    // 23h30 em São Paulo (UTC-3) já é o dia seguinte em UTC.
    const lateNight = new Date('2026-03-10T23:30:00-03:00');
    expect(todayISO(lateNight)).toBe('2026-03-10');
    const earlyMorning = new Date('2026-03-11T00:10:00-03:00');
    expect(todayISO(earlyMorning)).toBe('2026-03-11');
  });

  it('calcula dia da semana, semana e fim do mês', () => {
    expect(weekday('2026-12-28')).toBe(1); // segunda-feira
    expect(startOfWeek('2026-12-30')).toBe('2026-12-27');
    expect(endOfMonth('2024-02-10')).toBe('2024-02-29');
  });

  it('entende datas digitadas em formato brasileiro', () => {
    expect(parseFlexibleDate('14/03/2025')).toBe('2025-03-14');
    expect(parseFlexibleDate('1/2/25')).toBe('2025-02-01');
    expect(parseFlexibleDate('2025-03-14')).toBe('2025-03-14');
    expect(parseFlexibleDate('31/02/2025')).toBeNull();
    expect(parseFlexibleDate('ontem')).toBeNull();
  });
});
