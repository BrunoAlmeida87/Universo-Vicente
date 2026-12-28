/**
 * Funções puras para as timelines com eixo de tempo contínuo (horizontal e por
 * categorias): presets de zoom, marcações do eixo por data ou idade e
 * distribuição dos itens em faixas sem sobreposição.
 */
import { DAY_IN_MS, MONTHS_SHORT_PT, isoToTime, timeToISO, addMonths, parseISODate } from '@/lib/dates';
import { dateAtAge, formatMonthsShort } from '@/lib/age';

export type ZoomPreset = 'dia' | 'semana' | 'mes' | 'trimestre' | 'ano';

/** Janela visível (em dias) de cada nível de zoom. */
export const ZOOM_PRESETS: Record<ZoomPreset, { label: string; days: number }> = {
  dia: { label: 'Dia', days: 10 },
  semana: { label: 'Semana', days: 56 },
  mes: { label: 'Mês', days: 182 },
  trimestre: { label: 'Trimestre', days: 540 },
  ano: { label: 'Ano', days: 1460 },
};

export function nearestPreset(spanDays: number): ZoomPreset {
  let best: ZoomPreset = 'mes';
  let bestDiff = Infinity;
  for (const [k, v] of Object.entries(ZOOM_PRESETS) as Array<[ZoomPreset, { days: number }]>) {
    const d = Math.abs(Math.log(spanDays / v.days));
    if (d < bestDiff) {
      bestDiff = d;
      best = k;
    }
  }
  return best;
}

export interface Tick {
  time: number;
  label: string;
  major: boolean;
}

/** Marcações do eixo por data, adaptadas ao intervalo visível. */
export function dateTicks(from: number, to: number, maxTicks = 12): Tick[] {
  const spanDays = (to - from) / DAY_IN_MS;
  const out: Tick[] = [];
  const startISO = timeToISO(from);
  const endISO = timeToISO(to);
  if (spanDays <= 45) {
    const step = Math.max(1, Math.ceil(spanDays / maxTicks));
    let t = Math.floor(from / DAY_IN_MS) * DAY_IN_MS;
    while (t <= to) {
      const iso = timeToISO(t);
      const { d, m } = parseISODate(iso);
      if (Math.round(t / DAY_IN_MS) % step === 0) out.push({ time: t, label: d === 1 ? `1 ${MONTHS_SHORT_PT[m - 1]}` : String(d), major: d === 1 });
      t += DAY_IN_MS;
    }
    return out;
  }
  if (spanDays <= 900) {
    const months = Math.ceil(spanDays / 30);
    const step = [1, 2, 3, 6].find((s) => months / s <= maxTicks) ?? 6;
    let cursor = `${startISO.slice(0, 7)}-01`;
    let guard = 0;
    while (cursor <= endISO && guard++ < 500) {
      const { y, m } = parseISODate(cursor);
      if ((m - 1) % step === 0) {
        const t = isoToTime(cursor);
        if (t >= from) out.push({ time: t, label: m === 1 ? String(y) : `${MONTHS_SHORT_PT[m - 1]}${spanDays > 200 ? '' : ` ${String(y).slice(2)}`}`, major: m === 1 });
      }
      cursor = addMonths(cursor, 1);
    }
    return out;
  }
  const years = spanDays / 365;
  const step = [1, 2, 5, 10, 20].find((s) => years / s <= maxTicks) ?? 20;
  for (let y = Number(startISO.slice(0, 4)); y <= Number(endISO.slice(0, 4)) + 1; y++) {
    if (y % step) continue;
    const t = isoToTime(`${y}-01-01`);
    if (t >= from && t <= to) out.push({ time: t, label: String(y), major: true });
  }
  return out;
}

/** Marcações do eixo por idade (meses/anos completos desde o nascimento). */
export function ageTicks(from: number, to: number, birthDate: string, maxTicks = 12): Tick[] {
  const birth = isoToTime(birthDate);
  const spanDays = (to - from) / DAY_IN_MS;
  const out: Tick[] = [];
  if (spanDays <= 45) {
    const step = Math.max(1, Math.ceil(spanDays / maxTicks));
    let t = Math.max(birth, Math.floor(from / DAY_IN_MS) * DAY_IN_MS);
    while (t <= to) {
      const days = Math.round((t - birth) / DAY_IN_MS);
      if (days % step === 0) out.push({ time: t, label: `${days}d`, major: days % 30 === 0 });
      t += DAY_IN_MS;
    }
    return out;
  }
  const totalMonths = Math.ceil(spanDays / 30.44);
  const step = [1, 2, 3, 6, 12, 24, 60].find((s) => totalMonths / s <= maxTicks) ?? 60;
  for (let months = 0; months <= 12 * 120; months += step) {
    const t = isoToTime(dateAtAge(birthDate, 0, months));
    if (t > to) break;
    if (t < from) continue;
    out.push({ time: t, label: months === 0 ? 'nasc.' : formatMonthsShort(months), major: months % 12 === 0 });
  }
  return out;
}

export interface LaneItem {
  x: number;
  width: number;
}

/**
 * Distribui itens (ordenados por x) em até `maxLanes` faixas sem sobreposição.
 * Retorna o índice da faixa de cada item ou -1 quando não couber (vai para um grupo).
 */
export function assignLanes(items: LaneItem[], maxLanes: number, gap = 6): number[] {
  const laneEnds: number[] = [];
  return items.map((it) => {
    const start = it.x - it.width / 2;
    for (let lane = 0; lane < maxLanes; lane++) {
      if (laneEnds[lane] === undefined || laneEnds[lane] + gap <= start) {
        laneEnds[lane] = start + it.width;
        return lane;
      }
    }
    return -1;
  });
}

export interface Cluster<T> {
  x: number;
  from: number;
  to: number;
  items: T[];
}

/** Agrupa itens que não couberam em faixas, unindo vizinhos a menos de `radius` px. */
export function clusterOverflow<T>(items: Array<{ x: number; time: number; item: T }>, radius: number): Array<Cluster<T>> {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const out: Array<Cluster<T> & { sumX: number }> = [];
  for (const it of sorted) {
    const last = out[out.length - 1];
    if (last && it.x - last.x <= radius) {
      last.items.push(it.item);
      last.sumX += it.x;
      last.x = last.sumX / last.items.length;
      last.from = Math.min(last.from, it.time);
      last.to = Math.max(last.to, it.time);
    } else out.push({ x: it.x, sumX: it.x, from: it.time, to: it.time, items: [it.item] });
  }
  return out.map(({ sumX: _s, ...c }) => c);
}
