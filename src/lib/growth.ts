/**
 * Crescimento: cálculos sobre as medidas registradas e, quando disponíveis, as
 * tabelas oficiais dos Padrões de Crescimento Infantil da OMS (0 a 5 anos).
 *
 * As fórmulas são as publicadas pela OMS (método LMS):
 *   z = ((y / M)^L − 1) / (L·S)            (L ≠ 0)
 *   valor no escore z = M · (1 + L·S·z)^(1/L)
 * Para peso e IMC, acima de +3 ou abaixo de −3 a OMS usa a extensão
 * "restrita" (distância entre as curvas de ±2 e ±3), que também está aqui.
 *
 * Nenhuma interpretação clínica é produzida: o app mostra os números e as curvas,
 * e quem interpreta é a família com o profissional de saúde.
 */
import { diffDays } from './dates';
import type { GrowthMeasurement, Profile } from '@/domain/schema';

export type WhoIndicator = 'wfa' | 'lhfa' | 'hcfa' | 'bfa';
export type WhoSex = 'male' | 'female';

export interface LmsTable {
  l: number[];
  m: number[];
  s: number[];
}

export interface WhoData {
  source: string;
  url: string;
  reference: string;
  license: string;
  commit: string;
  maxAgeDays: number;
  lengthHeightSwitchDay: number;
  indicators: Record<WhoIndicator, Record<WhoSex, LmsTable>>;
}

export const INDICATORS: Record<WhoIndicator, { label: string; short: string; unit: string; field: 'weightKg' | 'lengthCm' | 'headCm' | 'bmi'; digits: number }> = {
  wfa: { label: 'Peso por idade', short: 'Peso', unit: 'kg', field: 'weightKg', digits: 2 },
  lhfa: { label: 'Comprimento/altura por idade', short: 'Comprimento', unit: 'cm', field: 'lengthCm', digits: 1 },
  hcfa: { label: 'Perímetro cefálico por idade', short: 'Perímetro cefálico', unit: 'cm', field: 'headCm', digits: 1 },
  bfa: { label: 'IMC por idade', short: 'IMC', unit: 'kg/m²', field: 'bmi', digits: 1 },
};

/** Percentis desenhados nas curvas (o conjunto usado nos gráficos da OMS). */
export const PERCENTILE_LINES = [3, 15, 50, 85, 97] as const;

/* ------------------------------------------------------------------ */
/* Carregamento                                                        */
/* ------------------------------------------------------------------ */

// import.meta.glob devolve {} se o arquivo não existir: o recurso fica desativado, sem quebrar o build.
const whoFiles = import.meta.glob<{ default: WhoData }>('../data/who/who-growth-standards.json');
let cache: Promise<WhoData | null> | null = null;

export function hasWhoData(): boolean {
  return Object.keys(whoFiles).length > 0;
}

export function loadWhoData(): Promise<WhoData | null> {
  if (!cache) {
    const loader = Object.values(whoFiles)[0];
    cache = loader
      ? loader()
          .then((m) => (isValidWho(m.default) ? m.default : null))
          .catch(() => null)
      : Promise.resolve(null);
  }
  return cache;
}

export function isValidWho(d: unknown): d is WhoData {
  if (!d || typeof d !== 'object') return false;
  const w = d as WhoData;
  if (!w.indicators || typeof w.maxAgeDays !== 'number') return false;
  return (['wfa', 'lhfa', 'hcfa', 'bfa'] as const).every((k) =>
    (['male', 'female'] as const).every((s) => {
      const t = w.indicators[k]?.[s];
      return t && t.l.length === w.maxAgeDays + 1 && t.m.length === t.l.length && t.s.length === t.l.length;
    }),
  );
}

/* ------------------------------------------------------------------ */
/* LMS                                                                 */
/* ------------------------------------------------------------------ */

export interface Lms {
  l: number;
  m: number;
  s: number;
}

/** Valores L, M e S para a idade em dias (as tabelas são diárias). */
export function lmsAt(table: LmsTable, ageDays: number): Lms | null {
  const d = Math.round(ageDays);
  if (d < 0 || d >= table.l.length) return null;
  return { l: table.l[d], m: table.m[d], s: table.s[d] };
}

export function valueAtZ({ l, m, s }: Lms, z: number): number {
  if (l === 0) return m * Math.exp(s * z);
  return m * Math.pow(1 + l * s * z, 1 / l);
}

/** Escore z de uma medida. `restricted` aplica a extensão da OMS além de ±3 (peso e IMC). */
export function zScore(y: number, lms: Lms, restricted = false): number {
  const { l, m, s } = lms;
  const z = l === 0 ? Math.log(y / m) / s : (Math.pow(y / m, l) - 1) / (l * s);
  if (!restricted || Math.abs(z) <= 3) return z;
  if (z > 3) {
    const sd3 = valueAtZ(lms, 3);
    const sd23 = sd3 - valueAtZ(lms, 2);
    return 3 + (y - sd3) / sd23;
  }
  const sd3n = valueAtZ(lms, -3);
  const sd23n = valueAtZ(lms, -2) - sd3n;
  return -3 + (y - sd3n) / sd23n;
}

/** Função de distribuição normal padrão (aproximação de Abramowitz–Stegun, erro < 1e-7). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}

/** Inverso da normal padrão (Acklam), usado para desenhar as curvas de percentil. */
export function normalQuantile(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p <= 0 || p >= 1) throw new RangeError('p deve estar entre 0 e 1');
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) return -normalQuantile(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* ------------------------------------------------------------------ */
/* Medidas                                                             */
/* ------------------------------------------------------------------ */

/**
 * A OMS mede comprimento deitado até 2 anos (730 dias) e altura em pé depois.
 * Quando a medida foi feita do outro jeito, a OMS soma/subtrai 0,7 cm antes de
 * comparar com as curvas. Sem o método informado, nada é ajustado.
 */
export function adjustedLength(lengthCm: number, method: GrowthMeasurement['measurementMethod'], ageDays: number, switchDay = 731): { value: number; adjusted: number } {
  if (method === 'em-pe' && ageDays < switchDay) return { value: lengthCm + 0.7, adjusted: 0.7 };
  if (method === 'deitado' && ageDays >= switchDay) return { value: lengthCm - 0.7, adjusted: -0.7 };
  return { value: lengthCm, adjusted: 0 };
}

export function bmi(weightKg: number | null, lengthCm: number | null): number | null {
  if (!weightKg || !lengthCm) return null;
  const m = lengthCm / 100;
  return weightKg / (m * m);
}

export interface MeasurementRow {
  measurement: GrowthMeasurement;
  ageDays: number | null;
  weightKg: number | null;
  lengthCm: number | null;
  /** Comprimento/altura ajustado(a) para comparar com a curva (±0,7 cm). */
  lengthForCurve: number | null;
  lengthAdjustment: number;
  headCm: number | null;
  bmi: number | null;
}

export function measurementRows(measurements: GrowthMeasurement[], birthDate: string | null): MeasurementRow[] {
  return measurements
    .filter((m) => !m.deletedAt)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((m) => {
      const ageDays = birthDate ? diffDays(birthDate, m.date) : null;
      const adj = m.lengthCm && ageDays !== null && ageDays >= 0 ? adjustedLength(m.lengthCm, m.measurementMethod, ageDays) : { value: m.lengthCm, adjusted: 0 };
      return {
        measurement: m,
        ageDays,
        weightKg: m.weightKg,
        lengthCm: m.lengthCm,
        lengthForCurve: adj.value ?? null,
        lengthAdjustment: adj.adjusted,
        headCm: m.headCm,
        // A OMS calcula o IMC com o comprimento/altura já ajustado.
        bmi: bmi(m.weightKg, adj.value ?? null),
      };
    });
}

export function valueFor(row: MeasurementRow, indicator: WhoIndicator): number | null {
  if (indicator === 'wfa') return row.weightKg;
  if (indicator === 'lhfa') return row.lengthForCurve;
  if (indicator === 'hcfa') return row.headCm;
  return row.bmi;
}

export interface Gain {
  from: MeasurementRow;
  to: MeasurementRow;
  days: number;
  weightG: number | null;
  weightGPerDay: number | null;
  lengthCm: number | null;
  lengthCmPerMonth: number | null;
  headCm: number | null;
}

/** Diferenças entre medidas consecutivas de cada grandeza (ignora medidas ausentes). */
export function gains(rows: MeasurementRow[]): Gain[] {
  const out: Gain[] = [];
  for (let i = 1; i < rows.length; i++) {
    const to = rows[i];
    const from = rows[i - 1];
    const days = diffDays(from.measurement.date, to.measurement.date);
    if (days <= 0) continue;
    const prevWith = (pick: (r: MeasurementRow) => number | null) => {
      for (let j = i - 1; j >= 0; j--) if (pick(rows[j]) !== null) return rows[j];
      return null;
    };
    const pw = to.weightKg !== null ? prevWith((r) => r.weightKg) : null;
    const pl = to.lengthCm !== null ? prevWith((r) => r.lengthCm) : null;
    const ph = to.headCm !== null ? prevWith((r) => r.headCm) : null;
    const dw = pw ? diffDays(pw.measurement.date, to.measurement.date) : 0;
    const dl = pl ? diffDays(pl.measurement.date, to.measurement.date) : 0;
    out.push({
      from,
      to,
      days,
      weightG: pw && dw > 0 ? Math.round((to.weightKg! - pw.weightKg!) * 1000) : null,
      weightGPerDay: pw && dw > 0 ? ((to.weightKg! - pw.weightKg!) * 1000) / dw : null,
      lengthCm: pl && dl > 0 ? +(to.lengthCm! - pl.lengthCm!).toFixed(1) : null,
      lengthCmPerMonth: pl && dl > 0 ? ((to.lengthCm! - pl.lengthCm!) / dl) * 30.4375 : null,
      headCm: ph ? +(to.headCm! - ph.headCm!).toFixed(1) : null,
    });
  }
  return out;
}

export type WhoUnavailable = 'no-data' | 'no-sex' | 'no-birth' | null;

export function whoUnavailableReason(data: WhoData | null, profile: Pick<Profile, 'sex' | 'birthDate'>): WhoUnavailable {
  if (!data) return 'no-data';
  if (!profile.birthDate) return 'no-birth';
  if (!profile.sex) return 'no-sex';
  return null;
}

export interface CurvePoint {
  ageDays: number;
  ageMonths: number;
  p3: number;
  p15: number;
  p50: number;
  p85: number;
  p97: number;
}

/** Curvas de percentil (P3, P15, P50, P85, P97) amostradas a cada `step` dias. */
export function percentileCurves(table: LmsTable, fromDay: number, toDay: number, step = 7): CurvePoint[] {
  const zs = PERCENTILE_LINES.map((p) => [p, normalQuantile(p / 100)] as const);
  const out: CurvePoint[] = [];
  const last = Math.min(toDay, table.l.length - 1);
  for (let d = Math.max(0, fromDay); d <= last; d += step) out.push(curveAt(table, d, zs));
  if (out.length && out[out.length - 1].ageDays !== last) out.push(curveAt(table, last, zs));
  return out;
}

function curveAt(table: LmsTable, d: number, zs: ReadonlyArray<readonly [number, number]>): CurvePoint {
  const lms = lmsAt(table, d)!;
  const v = Object.fromEntries(zs.map(([p, z]) => [`p${p}`, valueAtZ(lms, z)])) as Pick<CurvePoint, 'p3' | 'p15' | 'p50' | 'p85' | 'p97'>;
  return { ageDays: d, ageMonths: d / 30.4375, ...v };
}

export interface Standing {
  z: number;
  percentile: number;
}

export function standing(data: WhoData, sex: WhoSex, indicator: WhoIndicator, ageDays: number | null, value: number | null): Standing | null {
  if (ageDays === null || value === null || ageDays < 0 || ageDays > data.maxAgeDays) return null;
  const lms = lmsAt(data.indicators[indicator][sex], ageDays);
  if (!lms) return null;
  const z = zScore(value, lms, indicator === 'wfa' || indicator === 'bfa');
  return { z, percentile: normalCdf(z) * 100 };
}

/** "percentil 52" com uma casa abaixo de 1 e acima de 99, como nas ferramentas da OMS. */
export function formatPercentile(p: number): string {
  if (p < 0.1) return '< 0,1';
  if (p > 99.9) return '> 99,9';
  const v = p < 1 || p > 99 ? p.toFixed(1) : Math.round(p).toString();
  return v.replace('.', ',');
}

export function formatZ(z: number): string {
  const v = z.toFixed(2).replace('.', ',').replace('-', '−');
  return z > 0 ? `+${v}` : v;
}
