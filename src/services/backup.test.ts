import { afterEach, describe, expect, it } from 'vitest';
import {
  analyzeImport,
  applyImport,
  buildBackupZip,
  cleanOrphanBlobs,
  datasetToJSON,
  encryptBackup,
  parseImportFile,
  PasswordRequiredError,
  pendingNewReferences,
  prepareIncoming,
  referencedBlobIds,
} from './backup';
import { eventsToCSV } from './csv';
import { loadDataset, seedDemo } from './repository';
import { createVault, destroySpace, openDemoSpace } from './storage/spaces';
import { WrongPasswordError } from './crypto/crypto';
import { emptyDataset } from '@/domain/schema';
import { makeEvent, makePerson } from '@/test/factories';

const TODAY = '2026-12-28';
const PASSWORD = 'senha do backup de teste';

afterEach(async () => {
  await destroySpace('demo');
  await destroySpace('private');
});

function asFile(bytes: Uint8Array | string, name: string) {
  return new File([bytes as BlobPart], name);
}

describe('backup completo', () => {
  it('ZIP: guarda dados e mídias e restaura tudo em outro espaço (criptografado)', async () => {
    const demo = await openDemoSpace();
    await seedDemo(demo, TODAY);
    const source = await loadDataset(demo);
    const { bytes, manifest } = await buildBackupZip(demo, source);
    expect(manifest.counts.events).toBe(source.events.length);
    expect(manifest.media.length).toBeGreaterThan(0);
    expect(manifest.sha256).toMatch(/^[0-9a-f]{64}$/);

    const parsed = await parseImportFile(asFile(bytes, 'backup.zip'));
    expect(parsed.kind).toBe('zip');
    expect(parsed.rejected).toEqual([]);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.blobs.size).toBe(manifest.media.length);

    const vault = await createVault(PASSWORD);
    await applyImport(vault, emptyDataset(), parsed.dataset, parsed.blobs, { mode: 'replace', skipContentDuplicates: false, importProfile: true });
    const restored = await loadDataset(vault);
    expect(restored.events.map((e) => e.id).sort()).toEqual(source.events.map((e) => e.id).sort());
    expect(restored.words).toHaveLength(source.words.length);
    expect(restored.growth).toHaveLength(source.growth.length);
    expect(restored.profile?.displayName).toBe(source.profile?.displayName);
    // Todas as mídias referenciadas foram restauradas byte a byte.
    for (const id of referencedBlobIds(source)) {
      const a = await demo.getBlob(id);
      const b = await vault.getBlob(id);
      expect(b, id).not.toBeNull();
      expect(new Uint8Array(await b!.arrayBuffer())).toEqual(new Uint8Array(await a!.arrayBuffer()));
    }
    demo.close();
    vault.close();
  });

  it('backup criptografado exige a senha correta', async () => {
    const demo = await openDemoSpace();
    await seedDemo(demo, TODAY);
    const { bytes } = await buildBackupZip(demo, await loadDataset(demo));
    const encrypted = await encryptBackup(bytes, PASSWORD);
    const file = asFile(encrypted, 'backup.uvbackup');
    await expect(parseImportFile(file)).rejects.toBeInstanceOf(PasswordRequiredError);
    await expect(parseImportFile(file, { password: 'outra senha qualquer' })).rejects.toBeInstanceOf(WrongPasswordError);
    const parsed = await parseImportFile(file, { password: PASSWORD });
    expect(parsed.kind).toBe('encrypted');
    expect(parsed.dataset.events.length).toBeGreaterThanOrEqual(80);
    demo.close();
  });

  it('avisa quando o ZIP foi alterado (soma de verificação)', async () => {
    const { zipSync, unzipSync, strToU8, strFromU8 } = await import('fflate');
    const demo = await openDemoSpace();
    await seedDemo(demo, TODAY);
    const { bytes } = await buildBackupZip(demo, await loadDataset(demo));
    const entries = unzipSync(bytes);
    entries['universo-vicente.json'] = strToU8(strFromU8(entries['universo-vicente.json']).replace('"Vicente"', '"Vicente!"'));
    const parsed = await parseImportFile(asFile(zipSync(entries), 'alterado.zip'));
    expect(parsed.warnings.join(' ')).toMatch(/soma de verificação/);
    demo.close();
  });
});

describe('importação', () => {
  it('aceita uma lista simples de acontecimentos (versão 0) e descarta registros inválidos', async () => {
    const json = JSON.stringify([
      { id: 'x1', title: 'Válido', date: '2025-01-01' },
      { id: 'x2', title: '', date: '2025-01-02' },
      { id: 'x3', title: 'Data impossível', date: '2025-02-30' },
    ]);
    const parsed = await parseImportFile(asFile(json, 'lista.json'));
    expect(parsed.dataset.events.map((e) => e.id)).toEqual(['x1']);
    expect(parsed.rejected).toHaveLength(2);
  });

  it('recusa arquivos de versão mais nova e JSON inválido com mensagens claras', async () => {
    await expect(parseImportFile(asFile(JSON.stringify({ format: 'universo-vicente', schemaVersion: 999, events: [] }), 'novo.json'))).rejects.toThrow(/versão mais nova/);
    await expect(parseImportFile(asFile('{ quebrado', 'x.json'))).rejects.toThrow(/JSON inválido/);
  });

  it('identifica novos, atualizados, iguais e prováveis duplicados', () => {
    const current = emptyDataset();
    current.events = [makeEvent({ id: 'a', title: 'Primeiro banho', date: '2025-03-01', updatedAt: '2025-03-01T10:00:00.000Z' }), makeEvent({ id: 'b', title: 'Igual' })];
    const incoming = emptyDataset();
    incoming.events = [
      { ...current.events[0], title: 'Primeiro banho!', updatedAt: '2025-04-01T10:00:00.000Z' },
      current.events[1],
      makeEvent({ id: 'c', title: 'Novo' }),
      makeEvent({ id: 'd', title: 'primeiro banho', date: '2025-03-01' }),
    ];
    const plan = analyzeImport(current, incoming);
    expect(plan.collections.events).toMatchObject({ incoming: 4, added: 2, updated: 1, identical: 1, contentDuplicates: 1 });
    expect(plan.duplicateEvents[0].existing.id).toBe('a');
  });

  it('mesclar: mantém a versão local quando ela é mais recente e pode ignorar duplicados', async () => {
    const demo = await openDemoSpace();
    const local = makeEvent({ id: 'a', title: 'Editado depois', date: '2025-03-01', updatedAt: '2026-01-01T00:00:00.000Z' });
    await demo.put('events', local);
    const current = await loadDataset(demo);
    const incoming = emptyDataset();
    incoming.events = [
      { ...local, title: 'Versão antiga', updatedAt: '2025-01-01T00:00:00.000Z' },
      makeEvent({ id: 'dup', title: 'Editado depois', date: '2025-03-01' }),
      makeEvent({ id: 'novo', title: 'Novo' }),
    ];
    await applyImport(demo, current, incoming, new Map(), { mode: 'merge', skipContentDuplicates: true, importProfile: false });
    const after = await loadDataset(demo);
    expect(after.events.map((e) => e.id).sort()).toEqual(['a', 'novo']);
    expect(after.events.find((e) => e.id === 'a')?.title).toBe('Editado depois');
    expect(after.events.find((e) => e.id === 'novo')?.history.at(-1)?.action).toBe('imported');
    demo.close();
  });

  it('CSV de um registro existente não apaga suas mídias', async () => {
    const demo = await openDemoSpace();
    const withMedia = makeEvent({ id: 'm', title: 'Com foto', media: [{ id: 'f', type: 'photo', blobId: 'blob-f' } as never] });
    await demo.put('events', withMedia);
    const current = await loadDataset(demo);
    const parsed = await parseImportFile(asFile(eventsToCSV([{ ...withMedia, title: 'Com foto (editado)' }]), 'x.csv'), { csv: { categories: current.categories, people: [] } });
    const incoming = prepareIncoming(parsed, current);
    await applyImport(demo, current, incoming, new Map(), { mode: 'merge', skipContentDuplicates: true, importProfile: false });
    const after = (await loadDataset(demo)).events[0];
    expect(after.title).toBe('Com foto (editado)');
    expect(after.media).toHaveLength(1);
    demo.close();
  });

  it('JSON exportado é reimportável sem perdas', async () => {
    const ds = emptyDataset();
    ds.events = [makeEvent({ id: 'j1', title: 'Exportado', tags: ['a'] })];
    const parsed = await parseImportFile(asFile(datasetToJSON(ds), 'dados.json'));
    expect(parsed.dataset.events).toEqual(ds.events);
  });
});

describe('limpeza de mídias órfãs', () => {
  it('remove apenas arquivos não referenciados', async () => {
    const demo = await openDemoSpace();
    await demo.putBlob('usado', new Blob(['a']));
    await demo.putBlob('usado__thumb', new Blob(['a']));
    await demo.putBlob('orfao', new Blob(['bb']));
    await demo.putBlob('rascunho', new Blob(['c']));
    const ds = emptyDataset();
    ds.events = [makeEvent({ id: 'e', media: [{ id: 'm', type: 'photo', blobId: 'usado' } as never] })];
    const res = await cleanOrphanBlobs(demo, ds, ['rascunho']);
    expect(res.removed).toBe(1);
    expect((await demo.listBlobIds()).sort()).toEqual(['rascunho', 'usado', 'usado__thumb']);
    demo.close();
  });

  it('JSON no formato pedido ao ChatGPT (sem ids, pessoas por nome) é importado depois da revisão', async () => {
    const demo = await openDemoSpace();
    await demo.put('people', makePerson('mae', 'Helena', { nickname: 'Mamãe' }));
    const current = await loadDataset(demo);
    const json = JSON.stringify({
      format: 'universo-vicente',
      schemaVersion: 1,
      events: [
        { title: 'Primeiro banho de mar', date: '2025-01-05', categories: ['Experiências'], people: ['mamae', 'Tio Beto'] },
        { title: 'Lembrança sem data', datePrecision: 'unknown', categories: ['Música e ritmo'] },
      ],
    });
    const parsed = await parseImportFile(asFile(json, 'chatgpt.json'));
    expect(parsed.rejected).toEqual([]);
    expect(parsed.dataset.events.every((e) => e.id.startsWith('ev-'))).toBe(true);
    const incoming = prepareIncoming(parsed, current);
    const first = incoming.events.find((e) => e.title === 'Primeiro banho de mar')!;
    expect(first.people).toEqual(['mae', 'nova:Tio Beto']);
    expect(first.categories).toEqual(['experiencias']);
    const undated = incoming.events.find((e) => e.title === 'Lembrança sem data')!;
    expect(undated.date).toBeNull();
    expect(pendingNewReferences(incoming)).toEqual({ people: ['Tio Beto'], categories: ['Música e ritmo'] });
    await applyImport(demo, current, incoming, new Map(), { mode: 'merge', skipContentDuplicates: true, importProfile: false });
    const after = await loadDataset(demo);
    const beto = after.people.find((p) => p.name === 'Tio Beto')!;
    expect(after.events.find((e) => e.title === 'Primeiro banho de mar')?.people).toEqual(['mae', beto.id]);
    expect(after.categories.some((c) => c.label === 'Música e ritmo')).toBe(true);
    demo.close();
  });
});
