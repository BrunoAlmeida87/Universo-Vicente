import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { adaptExternalStructure, mapWordKind } from './importAdapters';
import { analyzeImport, applyImport, decideMerge, parseImportFile, prepareIncoming } from './backup';
import { loadDataset } from './repository';
import { createVault, destroySpace } from './storage/spaces';
import { verifyMilestoneImport } from '@/test/importVerification';
import { makeEvent } from '@/test/factories';
import { emptyDataset, type Dataset } from '@/domain/schema';
import type { StorageAdapter } from './storage/types';

const FIXTURE = join(__dirname, '..', 'test', 'fixtures', 'estrutura-marcos.exemplo.json');
const text = readFileSync(FIXTURE, 'utf-8');
const raw = () => JSON.parse(text) as Record<string, unknown> & { events: Array<Record<string, unknown>> };
const PASSWORD = 'senha de teste da estrutura de marcos';

const parse = (content: string | object) =>
  parseImportFile(new File([typeof content === 'string' ? content : JSON.stringify(content)], 'marcos.json', { type: 'application/json' }));

async function importInto(vault: StorageAdapter, content: string | object, opts: { overwriteLocal?: boolean; importProfile?: boolean } = {}) {
  const current = await loadDataset(vault);
  const parsed = await parse(content);
  const incoming = prepareIncoming(parsed, current);
  const plan = analyzeImport(current, incoming);
  await applyImport(vault, current, incoming, parsed.blobs, {
    mode: 'merge',
    skipContentDuplicates: true,
    importProfile: opts.importProfile ?? true,
    overwriteLocal: opts.overwriteLocal,
  });
  return { plan, after: await loadDataset(vault), parsed };
}

const opened: StorageAdapter[] = [];
async function openVault() {
  const vault = await createVault(PASSWORD);
  opened.push(vault);
  return vault;
}

afterEach(async () => {
  // Fecha o cofre mesmo quando o teste falha: uma conexão aberta bloquearia a remoção do banco.
  for (const v of opened.splice(0)) v.close();
  await destroySpace('private');
});

describe('estrutura de marcos (arquivo fictício)', () => {
  it('lê todos os acontecimentos, pessoas, medições e palavras sem perder campos', async () => {
    const parsed = await parse(text);
    expect(parsed.rejected).toEqual([]);
    const report = verifyMilestoneImport(raw(), parsed.dataset);
    expect(report.problems).toEqual([]);
    expect(report.counts).toMatchObject({ events: 6, people: 4, measurements: 2, vocabulary: 4, datedEvents: 5, agesComputed: 5 });
    expect(report.counts.eventFieldsCompared).toBe(6 * Object.keys(raw().events[0]).length);
  });

  it('não inventa valores: campos nulos continuam nulos e a precisão da data é preservada', async () => {
    const { dataset } = await parse(text);
    const ev = new Map(dataset.events.map((e) => [e.id, e]));
    for (const e of dataset.events) {
      expect(e.importance).toBeNull();
      expect(e.sourceType).toBeNull();
    }
    expect(ev.get('fic-002')!.isFirstTime).toBeNull();
    expect(ev.get('fic-004')!.isFirstTime).toBe(false);
    expect(ev.get('fic-003')!.datePrecision).toBe('approximate');
    expect(ev.get('fic-004')).toMatchObject({ date: '2025-05-01', datePrecision: 'month' });
    expect(ev.get('fic-006')).toMatchObject({ date: null, datePrecision: 'unknown' });
    // Relações ficam como no arquivo (não são espelhadas na importação).
    expect(ev.get('fic-005')!.relatedEvents).toEqual(['fic-002', 'fic-004']);
    expect(ev.get('fic-002')!.relatedEvents).toEqual(['fic-001']);
  });

  it('converte perfil, pessoas, medições e vocabulário e descreve cada conversão', async () => {
    const { dataset, sourceInfo } = await parse(text);
    expect(dataset.profile).toMatchObject({ displayName: 'Teo', birthDate: '2024-09-02', fullName: null });
    expect(dataset.people.map((p) => [p.id, p.name, p.relation])).toEqual([
      ['pai', 'Papai', 'pai'],
      ['mae', 'Mamãe', 'mae'],
      ['dinda', 'Dinda Lúcia', 'outro'],
      ['avo-materna', 'Vovó Cida', 'avo-materna'],
    ]);
    expect(dataset.growth).toEqual([
      expect.objectContaining({ id: 'medida-fic-003', date: '2025-03-10', weightKg: 7.4, lengthCm: 66, headCm: 42.5, eventId: 'fic-003', kind: null, measurementMethod: null }),
      expect.objectContaining({ id: 'medida-fic-005', lengthCm: 72.3, headCm: null, eventId: 'fic-005' }),
    ]);
    const words = dataset.words;
    expect(new Set(words.map((w) => w.id)).size).toBe(4);
    expect(words.map((w) => [w.word, w.kind, w.confirmation, w.recordedDate, w.firstAttemptDate, w.firstConfirmedDate])).toEqual([
      ['aaa', 'vocalizacao', null, '2025-01-15', null, null],
      ['mamã', 'palavra', null, '2025-07-22', null, null],
      // Memória com precisão de mês: não vira um dia inventado.
      ['papa', 'tentativa', null, null, null, null],
      ['mamã', 'palavra', null, '2025-07-22', null, null],
    ]);
    expect(words[1].tags).toEqual(['chamado']);
    expect(words[3].tags).toEqual([]);
    expect(sourceInfo).toMatchObject({ sourceVersion: '1.0', asOf: '2025-11-30', timeZone: 'America/Sao_Paulo' });
    expect(sourceInfo!.notes).toHaveLength(2);
    expect(sourceInfo!.conversions.join(' ')).toContain('“chamado”');
    expect(sourceInfo!.conversions.join(' ')).toContain('importância (6)');
  });

  it('mapeia os tipos de linguagem sem acento e mantém o tipo original quando não há equivalente', () => {
    expect(mapWordKind('Vocalização')).toEqual({ kind: 'vocalizacao', original: 'Vocalização', exact: true });
    expect(mapWordKind('chamado')).toEqual({ kind: 'palavra', original: 'chamado', exact: false });
    expect(mapWordKind(undefined)).toEqual({ kind: 'palavra', original: null, exact: false });
  });

  it('um backup do próprio aplicativo não passa pelo adaptador', () => {
    const backup = { format: 'universo-vicente', schemaVersion: 1, people: [], events: [] };
    expect(adaptExternalStructure(backup)).toEqual({ data: backup, info: null });
  });

  it('grava no cofre sem perdas e com a data de nascimento para as idades', async () => {
    const vault = await openVault();
    const { after } = await importInto(vault, text);
    expect(verifyMilestoneImport(raw(), after).problems).toEqual([]);
    expect(after.profile?.birthDate).toBe('2024-09-02');
    expect(after.events.every((e) => e.history.at(-1)?.action === 'imported')).toBe(true);
  });
});

describe('importação incremental por identificador', () => {
  it('reimportar o mesmo arquivo não duplica, não atualiza e não mexe no histórico', async () => {
    const vault = await openVault();
    const first = await importInto(vault, text);
    const { plan, after } = await importInto(vault, text);
    for (const c of ['events', 'people', 'words', 'growth'] as const)
      expect(plan.collections[c]).toMatchObject({ added: 0, updated: 0, keptLocal: 0, identical: first.after[c].length });
    expect(plan.profileChange).toBe(false);
    expect(after.events.map((e) => e.history.length)).toEqual(first.after.events.map((e) => e.history.length));
    expect(after.events).toHaveLength(6);
  });

  it('um arquivo com um acontecimento a mais importa só o novo', async () => {
    const vault = await openVault();
    await importInto(vault, text);
    const next = raw();
    next.events.push({ ...next.events[0], id: 'fic-007', title: 'Primeira papinha', date: '2025-08-01', relatedEvents: [] });
    const { plan, after } = await importInto(vault, next);
    expect(plan.collections.events).toMatchObject({ added: 1, updated: 0, identical: 6 });
    expect(after.events).toHaveLength(7);
  });

  it('aplica correções do arquivo em registros não editados no aplicativo e registra os campos no histórico', async () => {
    const vault = await openVault();
    await importInto(vault, text);
    const next = raw();
    next.events[1] = { ...next.events[1], description: 'Descrição corrigida no arquivo.' };
    const { plan, after } = await importInto(vault, next);
    expect(plan.collections.events).toMatchObject({ added: 0, updated: 1, identical: 5 });
    expect(plan.updates).toEqual([{ collection: 'events', id: 'fic-002', label: 'Primeiro “aaa” prolongado', fields: ['description'] }]);
    const ev = after.events.find((e) => e.id === 'fic-002')!;
    expect(ev.description).toBe('Descrição corrigida no arquivo.');
    expect(ev.history.at(-1)).toMatchObject({ action: 'imported', fields: ['description'] });
  });

  it('não sobrescreve o que foi editado no aplicativo, a menos que o usuário escolha', async () => {
    const vault = await openVault();
    const { after: imported } = await importInto(vault, text);
    const original = imported.events.find((e) => e.id === 'fic-001')!;
    await vault.put('events', { ...original, title: 'Sorriso (editado por nós)', importance: 5, updatedAt: '2026-01-02T10:00:00.000Z' });

    const kept = await importInto(vault, text);
    expect(kept.plan.collections.events).toMatchObject({ keptLocal: 1, updated: 0, identical: 5 });
    expect(kept.plan.localEdits).toEqual([{ collection: 'events', id: 'fic-001', label: 'Sorriso (editado por nós)', fields: ['importance', 'title'] }]);
    expect(kept.after.events.find((e) => e.id === 'fic-001')).toMatchObject({ title: 'Sorriso (editado por nós)', importance: 5 });

    const replaced = await importInto(vault, text, { overwriteLocal: true });
    expect(replaced.after.events.find((e) => e.id === 'fic-001')).toMatchObject({ title: 'Sorriso de resposta', importance: null });
  });

  it('a lixeira local prevalece: reimportar não restaura uma memória excluída', async () => {
    const vault = await openVault();
    const { after } = await importInto(vault, text);
    const ev = after.events.find((e) => e.id === 'fic-006')!;
    await vault.put('events', { ...ev, deletedAt: '2026-01-03T10:00:00.000Z' });
    const again = await importInto(vault, text);
    expect(again.plan.collections.events.identical).toBe(6);
    expect(again.after.events.find((e) => e.id === 'fic-006')!.deletedAt).not.toBeNull();
  });

  it('o perfil recebe só os campos informados no arquivo, sem apagar os atuais', async () => {
    const vault = await openVault();
    await vault.putProfile({ ...(await loadDataset(vault)).profile!, displayName: 'Teo', fullName: 'Nome Completo Fictício', birthDate: null });
    const { plan, after } = await importInto(vault, text);
    expect(plan.profileChanges).toEqual([{ field: 'birthDate', from: null, to: '2024-09-02' }]);
    expect(after.profile).toMatchObject({ displayName: 'Teo', fullName: 'Nome Completo Fictício', birthDate: '2024-09-02' });
  });

  it('mídias e comentários adicionados no aplicativo são preservados quando o arquivo não traz nenhum', () => {
    const cur = makeEvent({
      id: 'x',
      description: 'antes',
      media: [{ id: 'm', type: 'photo', blobId: 'b' } as never],
      comments: [{ id: 'c', author: '', personId: null, text: 'oi', createdAt: '2026-01-01T00:00:00.000Z' }],
    });
    const incoming = { ...makeEvent({ id: 'x', description: 'depois' }), updatedAt: null };
    const d = decideMerge('events', cur as never, incoming as never);
    expect(d.action).toBe('update');
    expect(d.fields).toEqual(['description']);
    expect((d.merged as unknown as Dataset['events'][number]).media).toHaveLength(1);
    expect((d.merged as unknown as Dataset['events'][number]).comments).toHaveLength(1);
  });

  it('backups do aplicativo continuam usando a data de atualização mais recente', () => {
    const cur = makeEvent({ id: 'y', title: 'Local', updatedAt: '2026-02-01T00:00:00.000Z' });
    expect(decideMerge('events', cur as never, { ...cur, title: 'Mais antigo', updatedAt: '2026-01-01T00:00:00.000Z' } as never).action).toBe('olderIgnored');
    expect(decideMerge('events', cur as never, { ...cur, title: 'Mais novo', updatedAt: '2026-03-01T00:00:00.000Z' } as never).action).toBe('update');
    expect(decideMerge('events', undefined, cur as never).action).toBe('add');
    expect(emptyDataset().events).toEqual([]);
  });
});
