/**
 * Árvore de conquistas: ligações entre memórias, de duas origens.
 *
 * - Relações registradas nas próprias memórias (`relatedEvents`), que podem vir de
 *   um arquivo importado ou do formulário. Uma relação não tem sentido próprio: a
 *   árvore a desenha da memória anterior para a posterior, e agrupa as memórias
 *   ligadas entre si numa trilha com o nome da área que elas mais compartilham.
 * - Ligações criadas na própria árvore (`skillLinks`), com trilha e sentido
 *   definidos pela família.
 *
 * Nenhuma ligação é inferida: só aparece o que foi registrado. A árvore organiza
 * lembranças; não indica pré-requisitos, atrasos ou dependências clínicas.
 */
import type { MemoryEvent, SkillLink } from '@/domain/schema';
import { compareEvents } from '@/domain/events';

export type TreeLinkOrigin = 'relation' | 'link';

export interface TreeLink {
  id: string;
  fromEventId: string;
  toEventId: string;
  track: string;
  origin: TreeLinkOrigin;
  note: string;
}

export const NO_TRACK = 'Sem trilha';
export const RELATED_TRACK = 'Memórias relacionadas';

/** Componentes conexos das relações (sem direção) entre as memórias dadas. */
function components(pairs: Array<[string, string]>): Map<string, number> {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (parent.get(c) !== r) {
      const n = parent.get(c)!;
      parent.set(c, r);
      c = n;
    }
    return r;
  };
  for (const [a, b] of pairs) {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  }
  const index = new Map<string, number>();
  const out = new Map<string, number>();
  for (const id of parent.keys()) {
    const r = find(id);
    if (!index.has(r)) index.set(r, index.size);
    out.set(id, index.get(r)!);
  }
  return out;
}

/**
 * Ligações a partir de `relatedEvents`: um par por relação (sem duplicar quando as
 * duas memórias citam uma à outra), da memória anterior para a posterior.
 */
export function relationLinks(events: MemoryEvent[], categoryLabel: (id: string) => string | null): TreeLink[] {
  const byId = new Map(events.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const pairs: Array<[MemoryEvent, MemoryEvent]> = [];
  for (const e of events)
    for (const rid of e.relatedEvents) {
      const other = byId.get(rid);
      if (!other || other.id === e.id) continue;
      const [first, second] = compareEvents(e, other) <= 0 ? [e, other] : [other, e];
      const key = `${first.id}>${second.id}`;
      if (seen.has(key) || seen.has(`${second.id}>${first.id}`)) continue;
      seen.add(key);
      pairs.push([first, second]);
    }
  const comp = components(pairs.map(([a, b]) => [a.id, b.id]));
  // Nome da trilha: a categoria presente no maior número de memórias do grupo (empate: a principal da memória mais antiga).
  const members = new Map<number, MemoryEvent[]>();
  for (const [id, c] of comp) members.set(c, [...(members.get(c) ?? []), byId.get(id)!]);
  const trackOf = new Map<number, string>();
  for (const [c, list] of members) {
    const sorted = list.slice().sort(compareEvents);
    const counts = new Map<string, number>();
    for (const e of sorted) for (const cat of new Set(e.categories)) counts.set(cat, (counts.get(cat) ?? 0) + 1);
    const firstPrimary = sorted[0].primaryCategory ?? sorted[0].categories[0] ?? null;
    let best: string | null = null;
    let bestCount = 0;
    for (const [cat, n] of counts) if (n > bestCount || (n === bestCount && cat === firstPrimary)) [best, bestCount] = [cat, n];
    trackOf.set(c, (best && categoryLabel(best)) || RELATED_TRACK);
  }
  return pairs.map(([a, b]) => ({ id: `rel:${a.id}>${b.id}`, fromEventId: a.id, toEventId: b.id, track: trackOf.get(comp.get(a.id)!)!, origin: 'relation' as const, note: '' }));
}

export function familyLinks(links: SkillLink[]): TreeLink[] {
  return links.map((l) => ({ id: l.id, fromEventId: l.fromEventId, toEventId: l.toEventId, track: l.track?.trim() || NO_TRACK, origin: 'link' as const, note: l.note }));
}

/** Junta as duas origens; uma ligação criada na árvore prevalece sobre a relação equivalente. */
export function treeLinks(events: MemoryEvent[], skillLinks: SkillLink[], categoryLabel: (id: string) => string | null, show: 'all' | TreeLinkOrigin = 'all'): TreeLink[] {
  const ids = new Set(events.map((e) => e.id));
  const fam = show === 'relation' ? [] : familyLinks(skillLinks).filter((l) => ids.has(l.fromEventId) && ids.has(l.toEventId));
  const pairKey = (l: TreeLink) => [l.fromEventId, l.toEventId].sort().join('|');
  const famPairs = new Set(fam.map(pairKey));
  const rel = show === 'link' ? [] : relationLinks(events, categoryLabel).filter((l) => !famPairs.has(pairKey(l)));
  return [...fam, ...rel];
}

export function groupByTrack(links: TreeLink[]): Map<string, TreeLink[]> {
  const tracks = new Map<string, TreeLink[]>();
  for (const l of links) tracks.set(l.track, [...(tracks.get(l.track) ?? []), l]);
  return new Map([...tracks.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')));
}
