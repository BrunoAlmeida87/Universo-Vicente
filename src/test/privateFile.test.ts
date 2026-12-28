/**
 * Verificação local e opcional com um arquivo de marcos REAL, que nunca entra no repositório.
 *
 *   UV_PRIVATE_FIXTURE=/caminho/fora/do/repo/marcos.json npm test -- privateFile
 *
 * Sem a variável, o teste é ignorado (como na CI). Ele só imprime contagens; em caso de
 * falha, as mensagens citam identificadores e nomes de campos, nunca o conteúdo.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyzeImport, applyImport, parseImportFile, prepareIncoming } from '@/services/backup';
import { loadDataset } from '@/services/repository';
import { createVault, destroySpace } from '@/services/storage/spaces';
import { verifyMilestoneImport } from './importVerification';

const path = process.env.UV_PRIVATE_FIXTURE;

afterEach(async () => {
  await destroySpace('private');
});

describe.skipIf(!path)('arquivo privado (verificação local)', () => {
  it('o arquivo está fora do repositório', () => {
    const full = resolve(path!);
    expect(existsSync(full)).toBe(true);
    expect(full.startsWith(resolve(__dirname, '..', '..') + '/')).toBe(false);
  });

  it('importa todos os acontecimentos sem perder informação, grava no cofre e reimporta sem duplicar', async () => {
    const text = readFileSync(path!, 'utf-8');
    const raw = JSON.parse(text) as Record<string, unknown>;
    const parsed = await parseImportFile(new File([text], 'marcos.json', { type: 'application/json' }));
    expect(parsed.rejected.map((r) => `${r.collection} #${r.index}`)).toEqual([]);
    const read = verifyMilestoneImport(raw, parsed.dataset);
    expect(read.problems).toEqual([]);

    const vault = await createVault('verificação local do arquivo privado');
    try {
      const current = await loadDataset(vault);
      const incoming = prepareIncoming(parsed, current);
      await applyImport(vault, current, incoming, parsed.blobs, { mode: 'merge', skipContentDuplicates: false, importProfile: true });
      const stored = await loadDataset(vault);
      const written = verifyMilestoneImport(raw, stored);
      expect(written.problems).toEqual([]);

      const again = analyzeImport(stored, prepareIncoming(await parseImportFile(new File([text], 'marcos.json')), stored));
      for (const c of ['events', 'people', 'words', 'growth'] as const) expect(again.collections[c]).toMatchObject({ added: 0, updated: 0, keptLocal: 0 });

      console.info('[verificação local]', JSON.stringify({ lidos: read.counts, gravados: written.counts, reimportação: 'sem novos nem atualizados' }));
    } finally {
      vault.close();
    }
  });
});
