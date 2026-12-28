/** Normaliza texto para busca: sem acentos, minúsculo, espaços simples. */
export function normalizeText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Verifica se todos os termos da consulta aparecem no texto normalizado. */
export function matchesQuery(haystack: string, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  return q.split(' ').every((term) => haystack.includes(term));
}

export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

export function lowerFirst(value: string): string {
  if (!value) return value;
  // Mantém maiúsculas em siglas e nomes próprios conhecidos de forma simples.
  if (value.length > 1 && value[1] === value[1].toUpperCase() && /[A-ZÀ-Ý]/.test(value[1])) return value;
  return value.charAt(0).toLocaleLowerCase('pt-BR') + value.slice(1);
}

export function pluralize(n: number, singular: string, plural: string): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? singular : plural}`;
}

export function formatNumber(n: number, digits = 0): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Envolve o texto em aspas curvas, sem duplicar aspas que já existam nas pontas. */
export function quoted(text: string): string {
  const t = text
    .trim()
    .replace(/^["“”'‘’«]+|["“”'‘’»]+$/g, '')
    .trim();
  return `“${t}”`;
}
