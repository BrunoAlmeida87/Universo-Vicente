import { describe, expect, it } from 'vitest';
import who from '@/data/who/who-growth-standards.json';
import {
  adjustedLength,
  bmi,
  formatPercentile,
  formatZ,
  gains,
  isValidWho,
  lmsAt,
  measurementRows,
  normalCdf,
  normalQuantile,
  percentileCurves,
  standing,
  valueAtZ,
  whoUnavailableReason,
  zScore,
  type WhoData,
} from './growth';
import type { GrowthMeasurement } from '@/domain/schema';

const data = who as unknown as WhoData;
const lms = (ind: keyof WhoData['indicators'], sex: 'male' | 'female', day: number) => lmsAt(data.indicators[ind][sex], day)!;

/** Valores publicados nas tabelas impressas da OMS (arredondados a 0,1). */
const PUBLISHED: Array<[keyof WhoData['indicators'], 'male' | 'female', number, number, number]> = [
  // indicador, sexo, idade (dias), escore z, valor publicado
  ['wfa', 'male', 0, -2, 2.5],
  ['wfa', 'male', 0, 0, 3.3],
  ['wfa', 'male', 0, 2, 4.4],
  ['wfa', 'female', 0, -2, 2.4],
  ['wfa', 'female', 0, 0, 3.2],
  ['wfa', 'female', 0, 2, 4.2],
  ['wfa', 'male', 365, -2, 7.7],
  ['wfa', 'male', 365, 0, 9.6],
  ['wfa', 'male', 365, 2, 12.0],
  ['lhfa', 'male', 0, -2, 46.1],
  ['lhfa', 'male', 0, 0, 49.9],
  ['lhfa', 'male', 0, 2, 53.7],
  ['lhfa', 'female', 0, -2, 45.4],
  ['lhfa', 'female', 0, 0, 49.1],
  ['lhfa', 'female', 0, 2, 52.9],
  ['hcfa', 'male', 0, -2, 31.9],
  ['hcfa', 'male', 0, 0, 34.5],
  ['hcfa', 'male', 0, 2, 37.0],
];

describe('tabelas da OMS', () => {
  it('o arquivo gerado é válido e cobre 0 a 1826 dias para os dois sexos', () => {
    expect(isValidWho(data)).toBe(true);
    expect(data.maxAgeDays).toBe(1826);
    expect(data.indicators.wfa.male.m[0]).toBe(3.3464);
    expect(data.url).toContain('WorldHealthOrganization/anthro');
  });

  it.each(PUBLISHED)('%s %s dia %i, z=%i → %f (tabela publicada)', (ind, sex, day, z, expected) => {
    expect(Math.abs(valueAtZ(lms(ind, sex, day), z) - expected)).toBeLessThanOrEqual(0.05 + 1e-9);
  });

  it('percentis do peso ao nascer (meninos): P3 2,5 · P15 2,9 · P50 3,3 · P85 3,9 · P97 4,3', () => {
    const [p] = percentileCurves(data.indicators.wfa.male, 0, 0);
    expect([p.p3, p.p15, p.p50, p.p85, p.p97].map((v) => +v.toFixed(1))).toEqual([2.5, 2.9, 3.3, 3.9, 4.3]);
  });

  it('escore z inverte o valor da curva e usa a extensão restrita além de ±3', () => {
    const l = lms('wfa', 'male', 200);
    for (const z of [-2.5, -1, 0, 0.7, 2.9]) expect(zScore(valueAtZ(l, z), l, true)).toBeCloseTo(z, 9);
    const sd3 = valueAtZ(l, 3);
    const sd2 = valueAtZ(l, 2);
    expect(zScore(sd3 + (sd3 - sd2), l, true)).toBeCloseTo(4, 9);
    const sd3n = valueAtZ(l, -3);
    const sd2n = valueAtZ(l, -2);
    expect(zScore(sd3n - (sd2n - sd3n), l, true)).toBeCloseTo(-4, 9);
    // Sem extensão (comprimento, perímetro cefálico) é a fórmula LMS pura.
    expect(zScore(sd3 + (sd3 - sd2), l, false)).not.toBeCloseTo(4, 2);
  });

  it('distribuição normal e inversa', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.959964)).toBeCloseTo(0.975, 6);
    expect(normalCdf(-1.880794)).toBeCloseTo(0.03, 6);
    expect(normalQuantile(0.97)).toBeCloseTo(1.880794, 5);
    expect(normalQuantile(0.15)).toBeCloseTo(-1.036433, 5);
    expect(normalQuantile(0.5)).toBeCloseTo(0, 9);
  });

  it('standing devolve null fora de 0–5 anos ou sem medida', () => {
    expect(standing(data, 'male', 'wfa', 1827, 18)).toBeNull();
    expect(standing(data, 'male', 'wfa', -1, 3)).toBeNull();
    expect(standing(data, 'male', 'wfa', 10, null)).toBeNull();
    const s = standing(data, 'male', 'wfa', 0, 3.3464)!;
    expect(s.z).toBeCloseTo(0, 6);
    expect(s.percentile).toBeCloseTo(50, 4);
  });
});

describe('medidas', () => {
  const m = (id: string, date: string, w: number | null, l: number | null, h: number | null, method: GrowthMeasurement['measurementMethod'] = 'deitado'): GrowthMeasurement => ({
    id,
    date,
    weightKg: w,
    lengthCm: l,
    headCm: h,
    measurementMethod: l ? method : null,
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

  it('ajusta 0,7 cm quando o método não corresponde à idade (regra da OMS)', () => {
    expect(adjustedLength(80, 'em-pe', 600)).toEqual({ value: 80.7, adjusted: 0.7 });
    expect(adjustedLength(90, 'deitado', 800)).toEqual({ value: 89.3, adjusted: -0.7 });
    expect(adjustedLength(80, 'deitado', 600)).toEqual({ value: 80, adjusted: 0 });
    expect(adjustedLength(90, 'em-pe', 731)).toEqual({ value: 90, adjusted: 0 });
    expect(adjustedLength(80, null, 600)).toEqual({ value: 80, adjusted: 0 });
  });

  it('IMC usa o comprimento ajustado e é nulo sem as duas medidas', () => {
    expect(bmi(10, 80)).toBeCloseTo(15.625, 6);
    expect(bmi(null, 80)).toBeNull();
    expect(bmi(10, null)).toBeNull();
    const [row] = measurementRows([m('a', '2025-07-01', 10, 80, null, 'em-pe')], '2024-01-01');
    expect(row.lengthForCurve).toBeCloseTo(80.7, 9);
    expect(row.bmi).toBeCloseTo(10 / 0.807 ** 2, 9);
  });

  it('ordena, ignora excluídas e calcula idade em dias', () => {
    const rows = measurementRows(
      [m('b', '2024-03-01', 5, null, null), { ...m('x', '2024-02-01', 4, null, null), deletedAt: '2024-02-02T00:00:00.000Z' }, m('a', '2024-01-01', 3.4, 50, 34.5)],
      '2024-01-01',
    );
    expect(rows.map((r) => [r.measurement.id, r.ageDays])).toEqual([
      ['a', 0],
      ['b', 60],
    ]);
  });

  it('ganhos comparam com a última medida existente de cada grandeza', () => {
    const rows = measurementRows([m('a', '2024-01-01', 3.4, 50, 34.5), m('b', '2024-01-31', 4.3, null, null), m('c', '2024-03-01', 5.1, 57, 38)], '2024-01-01');
    const g = gains(rows);
    expect(g).toHaveLength(2);
    expect(g[0].weightG).toBe(900);
    expect(g[0].weightGPerDay).toBeCloseTo(30, 9);
    expect(g[0].lengthCm).toBeNull();
    expect(g[1].weightG).toBe(800);
    // comprimento: de 50 (1/1) a 57 (1/3) = 7 cm em 60 dias
    expect(g[1].lengthCm).toBe(7);
    expect(g[1].lengthCmPerMonth).toBeCloseTo((7 / 60) * 30.4375, 9);
    expect(g[1].headCm).toBe(3.5);
  });

  it('motivos de indisponibilidade das curvas', () => {
    expect(whoUnavailableReason(null, { sex: 'male', birthDate: '2024-01-01' })).toBe('no-data');
    expect(whoUnavailableReason(data, { sex: null, birthDate: '2024-01-01' })).toBe('no-sex');
    expect(whoUnavailableReason(data, { sex: 'female', birthDate: null })).toBe('no-birth');
    expect(whoUnavailableReason(data, { sex: 'female', birthDate: '2024-01-01' })).toBeNull();
  });

  it('formatação', () => {
    expect(formatPercentile(52.4)).toBe('52');
    expect(formatPercentile(0.45)).toBe('0,5');
    expect(formatPercentile(99.95)).toBe('> 99,9');
    expect(formatZ(0.051)).toBe('+0,05');
    expect(formatZ(-1.2)).toBe('−1,20');
  });
});
