import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchSiteData, lastSiteSync, syncSiteData } from './siteData';
import { loadDataset } from './repository';
import { destroySpace, openSiteSpace } from './storage/spaces';
import { backupHistory } from './backup';
import type { StorageAdapter } from './storage/types';

// Estrutura fictícia, no mesmo formato do arquivo de dados do site.
const FIXTURE = join(__dirname, '..', 'test', 'fixtures', 'estrutura-marcos.exemplo.json');
const text = readFileSync(FIXTURE, 'utf-8');
type Raw = Record<string, unknown> & { events: Array<Record<string, unknown>> };
const raw = () => JSON.parse(text) as Raw;

const opened: StorageAdapter[] = [];
async function openSite() {
  const site = await openSiteSpace();
  opened.push(site);
  return site;
}

afterEach(async () => {
  opened.splice(0).forEach((s) => s.close());
  await destroySpace('site');
  vi.unstubAllGlobals();
});

describe('dados do site', () => {
  it('na primeira abertura grava tudo, o perfil e as categorias padrão', async () => {
    const site = await openSite();
    const out = await syncSiteData(site, text);
    expect(out.status).toBe('applied');
    const ds = await loadDataset(site);
    expect(ds.events).toHaveLength(raw().events.length);
    expect(ds.profile?.birthDate).toBe('2024-09-02');
    expect(ds.profile?.displayName).toBe('Teo');
    expect((await site.getAll('categories')).length).toBeGreaterThan(0);
    expect(out.status === 'applied' && out.sync).toMatchObject({ added: expect.any(Number), updated: 0, keptLocal: 0, rejected: 0, asOf: '2025-11-30' });
    expect(await lastSiteSync(site)).not.toBeNull();
    expect((await backupHistory(site))[0]).toMatchObject({ direction: 'import', kind: 'json' });
  });

  it('não refaz nada quando o arquivo não mudou', async () => {
    const site = await openSite();
    await syncSiteData(site, text);
    expect((await syncSiteData(site, text)).status).toBe('unchanged');
  });

  it('um arquivo novo acrescenta e atualiza, sem duplicar', async () => {
    const site = await openSite();
    await syncSiteData(site, text);
    const next = raw();
    next.events[0] = { ...next.events[0], title: 'Título corrigido no arquivo' };
    next.events.push({ ...next.events[1], id: 'fic-007', title: 'Memória nova no arquivo', relatedEvents: [] });
    const out = await syncSiteData(site, JSON.stringify(next));
    expect(out.status === 'applied' && out.sync).toMatchObject({ added: 1, updated: 1, keptLocal: 0 });
    const ds = await loadDataset(site);
    expect(ds.events).toHaveLength(next.events.length);
    expect(ds.events.find((e) => e.id === next.events[0].id)?.title).toBe('Título corrigido no arquivo');
    expect(ds.events.find((e) => e.id === next.events[0].id)?.history.at(-1)).toMatchObject({ action: 'imported', fields: ['title'] });
  });

  it('mantém o que foi editado neste navegador quando o arquivo muda o mesmo registro', async () => {
    const site = await openSite();
    await syncSiteData(site, text);
    const ds = await loadDataset(site);
    const target = ds.events.find((e) => e.id === 'fic-002')!;
    await site.put('events', { ...target, title: 'Editado no navegador', updatedAt: '2026-01-10T12:00:00.000Z' });
    const next = raw();
    next.events = next.events.map((e) => (e.id === 'fic-002' ? { ...e, title: 'Mudou no arquivo' } : e));
    const out = await syncSiteData(site, JSON.stringify(next));
    expect(out.status === 'applied' && out.sync).toMatchObject({ added: 0, updated: 0, keptLocal: 1 });
    expect((await loadDataset(site)).events.find((e) => e.id === 'fic-002')?.title).toBe('Editado no navegador');
  });

  it('descartar as edições (apagar o espaço) volta à versão do arquivo', async () => {
    let site = await openSite();
    await syncSiteData(site, text);
    const ds = await loadDataset(site);
    await site.put('events', { ...ds.events[0], title: 'Editado', updatedAt: '2026-01-10T12:00:00.000Z' });
    site.close();
    await destroySpace('site');
    site = await openSite();
    await syncSiteData(site, text);
    const again = await loadDataset(site);
    expect(again.events.find((e) => e.id === ds.events[0].id)?.title).toBe(ds.events[0].title);
  });

  it('lê o arquivo publicado e tolera a falta de conexão', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(text, { status: 200 })));
    expect(await fetchSiteData('/dados/vicente.json')).toBe(text);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('não encontrado', { status: 404 })));
    expect(await fetchSiteData('/dados/vicente.json')).toBeNull();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await fetchSiteData('/dados/vicente.json')).toBeNull();
  });
});
