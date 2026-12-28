/** Gerador pseudoaleatório determinístico (mulberry32) para layouts estáveis. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickRandom<T>(items: readonly T[], rnd: () => number = Math.random): T | undefined {
  if (!items.length) return undefined;
  return items[Math.floor(rnd() * items.length)];
}

export function weightedPick<T>(items: readonly T[], weight: (item: T) => number, rnd: () => number = Math.random): T | undefined {
  const total = items.reduce((sum, item) => sum + Math.max(0, weight(item)), 0);
  if (total <= 0) return pickRandom(items, rnd);
  let target = rnd() * total;
  for (const item of items) {
    target -= Math.max(0, weight(item));
    if (target <= 0) return item;
  }
  return items[items.length - 1];
}
