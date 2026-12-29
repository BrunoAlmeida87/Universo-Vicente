/**
 * O arquivo de dados publicado com o site (`public/dados/vicente.json`) entra inteiro no
 * aplicativo: cada campo de cada acontecimento, o perfil, as pessoas, as medidas e o
 * vocabulário são comparados com o que foi lido e com o que foi gravado no navegador.
 *
 * O teste não depende do conteúdo do arquivo (contagens, nomes ou datas): ele vale para
 * qualquer versão nova que a família publicar.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseImportFile } from '@/services/backup';
import { looksLikeExternalStructure } from '@/services/importAdapters';
import { loadDataset } from '@/services/repository';
import { syncSiteData } from '@/services/siteData';
import { destroySpace, openSiteSpace } from '@/services/storage/spaces';
import { eventAgeLabel } from '@/domain/events';
import { verifyMilestoneImport } from './importVerification';

const FILE = join(__dirname, '..', '..', 'public', 'dados', 'vicente.json');
const text = readFileSync(FILE, 'utf-8');
const raw = JSON.parse(text) as Record<string, unknown>;

afterEach(async () => {
  await destroySpace('site');
});

describe('arquivo de dados do site', () => {
  it('é lido sem registros recusados', async () => {
    const parsed = await parseImportFile(new File([text], 'vicente.json', { type: 'application/json' }));
    expect(parsed.rejected.map((r) => `${r.collection} #${r.index}: ${r.message}`)).toEqual([]);
    if (looksLikeExternalStructure(raw)) expect(verifyMilestoneImport(raw, parsed.dataset).problems).toEqual([]);
  });

  it('é gravado no navegador sem perder informação, com as idades calculadas, e reler não muda nada', async () => {
    const site = await openSiteSpace();
    try {
      const first = await syncSiteData(site, text);
      expect(first.status).toBe('applied');
      const stored = await loadDataset(site);
      if (looksLikeExternalStructure(raw)) {
        const check = verifyMilestoneImport(raw, stored);
        expect(check.problems).toEqual([]);
        expect(check.counts.agesComputed).toBe(check.counts.datedEvents);
        console.info('[dados do site]', JSON.stringify(check.counts));
      }
      for (const e of stored.events) if (e.date && stored.profile?.birthDate) expect(eventAgeLabel(e, stored.profile.birthDate), e.id).toBeTruthy();

      expect((await syncSiteData(site, text)).status).toBe('unchanged');
      const forced = await syncSiteData(site, text, { force: true });
      expect(forced.status === 'applied' && forced.sync).toMatchObject({ added: 0, updated: 0, keptLocal: 0, rejected: 0 });
    } finally {
      site.close();
    }
  });
});
