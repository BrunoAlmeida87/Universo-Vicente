import { describe, expect, it } from 'vitest';
import { buildDemoDataset, demoBirthDate } from './buildDemo';
import { COLLECTIONS, COLLECTION_SCHEMAS, datasetSchema, type CollectionName } from '@/domain/schema';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { ageAt } from '@/lib/age';

const TODAY = '2026-12-28';
const { dataset, blobs } = buildDemoDataset(TODAY);

describe('dados de demonstração', () => {
  it('tem mais de 80 acontecimentos válidos', () => {
    expect(dataset.events.length).toBeGreaterThanOrEqual(80);
    expect(datasetSchema.safeParse(dataset).success).toBe(true);
    for (const c of COLLECTIONS) for (const item of dataset[c] as unknown[]) expect(COLLECTION_SCHEMAS[c as CollectionName].safeParse(item).success).toBe(true);
  });

  it('é claramente fictício e identificável para remoção', () => {
    expect(dataset.isDemo).toBe(true);
    expect(dataset.profile?.isFictional).toBe(true);
    expect(dataset.profile?.fullName).toMatch(/Exemplo/);
    for (const e of dataset.events) {
      expect(e.isDemo, e.id).toBe(true);
      expect(e.id).toMatch(/^demo-\d{3}-/);
    }
    for (const p of dataset.people) expect(p.isDemo, p.id).toBe(true);
    for (const w of dataset.words) expect(w.isDemo, w.id).toBe(true);
  });

  it('usa datas relativas ao dia de hoje, nunca uma data de nascimento fixa', () => {
    expect(dataset.profile?.birthDate).toBe(demoBirthDate(TODAY));
    expect(buildDemoDataset('2030-05-10').dataset.profile?.birthDate).toBe(demoBirthDate('2030-05-10'));
    expect(ageAt(dataset.profile!.birthDate!, TODAY).totalMonths).toBe(22);
    for (const e of dataset.events) if (e.date) expect(e.date <= TODAY, `${e.id} ${e.date}`).toBe(true);
  });

  it('referencia apenas categorias, pessoas e acontecimentos existentes', () => {
    const cats = new Set([...DEFAULT_CATEGORIES, ...dataset.categories].map((c) => c.id));
    const people = new Set(dataset.people.map((p) => p.id));
    const ids = new Set(dataset.events.map((e) => e.id));
    for (const e of dataset.events) {
      for (const c of e.categories) expect(cats.has(c), `${e.id}: categoria ${c}`).toBe(true);
      for (const p of e.people) expect(people.has(p), `${e.id}: pessoa ${p}`).toBe(true);
      for (const r of e.relatedEvents) expect(ids.has(r), `${e.id}: relacionado ${r}`).toBe(true);
    }
    for (const l of dataset.skillLinks) {
      expect(ids.has(l.fromEventId)).toBe(true);
      expect(ids.has(l.toEventId)).toBe(true);
    }
  });

  it('gera mídias por código (sem fotos reais) para todas as referências', () => {
    const generated = new Set(blobs.map((b) => b.blobId));
    for (const e of dataset.events) for (const m of e.media) if (m.blobId) expect(generated.has(m.blobId), m.blobId).toBe(true);
    for (const m of dataset.events.flatMap((e) => e.media)) if (m.url) expect(m.url).toMatch(/^(\.\/)?demo\//);
  });

  it('cobre a variedade do modelo: sem data, intervalos, primeiras vezes e categorias múltiplas', () => {
    expect(dataset.events.some((e) => !e.date)).toBe(true);
    expect(dataset.events.some((e) => e.datePrecision === 'range')).toBe(true);
    expect(dataset.events.some((e) => e.datePrecision === 'approximate' || e.datePrecision === 'month')).toBe(true);
    expect(dataset.events.filter((e) => e.isFirstTime).length).toBeGreaterThan(10);
    expect(dataset.events.some((e) => e.categories.length > 1)).toBe(true);
    expect(dataset.events.some((e) => e.media.some((m) => m.type === 'video'))).toBe(true);
    expect(dataset.events.some((e) => e.media.some((m) => m.type === 'audio'))).toBe(true);
  });
});
