/**
 * Cores dos gráficos.
 *
 * As cores das categorias (tons terrosos) identificam as categorias no app, mas
 * muitas são parecidas demais para distinguir séries num gráfico. Os gráficos
 * usam então uma paleta própria, derivada das cores da marca e validada para
 * daltonismo e contraste (claro e escuro, ver docs/identidade-visual.md):
 *  - no máximo 6 séries com nome + "Outras" em cinza;
 *  - a cor segue a categoria (ordem pelo total geral, não pelo recorte filtrado),
 *    então filtrar não repinta as séries;
 *  - sequencial (mapa de calor): um único matiz, do claro ao escuro.
 */
import { useMemo } from 'react';
import { useActiveEvents, useCategories, useIsDark } from '@/hooks/useAppData';
import type { Category } from '@/domain/schema';

export const SERIES_LIGHT = ['#2F72B8', '#DC6B3C', '#1F9E7A', '#C48A0A', '#7A5CC8', '#D9578A'];
export const SERIES_DARK = ['#5B9BE0', '#DE7440', '#2DB58E', '#BE8A18', '#A08BEA', '#DC6896'];
export const HEAT_LIGHT = ['#94B4DC', '#6C95CA', '#4C7DBE', '#33619E', '#22446F'];
export const HEAT_DARK = ['#30548A', '#3F6CA8', '#5A8BCB', '#82AADA', '#B6D0EC'];
export const MAX_NAMED_SERIES = SERIES_LIGHT.length;

export interface ChartTheme {
  dark: boolean;
  series: string[];
  heat: string[];
  other: string;
  empty: string;
  surface: string;
  grid: string;
  axis: string;
  text: string;
  textSoft: string;
}

export function chartTheme(dark: boolean): ChartTheme {
  return dark
    ? { dark, series: SERIES_DARK, heat: HEAT_DARK, other: '#6B7A90', empty: '#1F3049', surface: '#142135', grid: '#24364f', axis: '#33496a', text: '#f3efe6', textSoft: '#9aa6b8' }
    : {
        dark,
        series: SERIES_LIGHT,
        heat: HEAT_LIGHT,
        other: '#9AA3AE',
        empty: '#EFEAE0',
        surface: '#fffdf9',
        grid: '#ebe5d8',
        axis: '#d6cebe',
        text: '#243b53',
        textSoft: '#5f6f82',
      };
}

export function useChartTheme(): ChartTheme {
  const dark = useIsDark();
  return useMemo(() => chartTheme(dark), [dark]);
}

export interface CategorySlots {
  /** Categorias com cor própria, na ordem fixa dos slots. */
  named: Category[];
  colorOf: (categoryId: string) => string;
  isNamed: (categoryId: string) => boolean;
}

/** Atribui slots às categorias mais frequentes no conjunto completo (estável sob filtros). */
export function useCategorySlots(theme: ChartTheme): CategorySlots {
  const all = useActiveEvents();
  const categories = useCategories(true);
  return useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of all) for (const c of e.categories) counts.set(c, (counts.get(c) ?? 0) + 1);
    const named = categories
      .filter((c) => counts.get(c.id))
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.order - b.order)
      .slice(0, MAX_NAMED_SERIES);
    const slot = new Map(named.map((c, i) => [c.id, i]));
    return {
      named,
      colorOf: (id) => (slot.has(id) ? theme.series[slot.get(id)!] : theme.other),
      isNamed: (id) => slot.has(id),
    };
  }, [all, categories, theme]);
}

/** Texto sobre um preenchimento colorido: branco ou quase-preto conforme a luminância. */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.3 ? '#16202c' : '#ffffff';
}
