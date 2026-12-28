/**
 * Prévia de importação/restauração: validação, duplicados, mesclar ou substituir.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileWarning } from 'lucide-react';
import { Modal } from '@/components/ui/overlay';
import { Button, Disclosure, Segmented, Switch } from '@/components/ui/primitives';
import { useData, currentDataset } from '@/stores/data';
import { useSession } from '@/stores/session';
import { confirmDialog, toast } from '@/stores/ui';
import { getActiveAdapter, loadDataset } from '@/services/repository';
import { analyzeImport, applyImport, pendingNewReferences, prepareIncoming, recordBackup, type ParsedImport } from '@/services/backup';
import { formatEventDate } from '@/domain/events';
import { formatBytes } from '@/services/media/processing';
import { pluralize } from '@/lib/text';
import type { CollectionName } from '@/domain/schema';

const COLLECTION_LABELS: Record<CollectionName, string> = {
  events: 'Memórias',
  people: 'Pessoas',
  categories: 'Categorias',
  words: 'Palavras',
  growth: 'Medidas de crescimento',
  letters: 'Cartas',
  stories: 'Frases e histórias',
  skillLinks: 'Ligações da árvore',
  savedFilters: 'Filtros salvos',
};

export function ImportReview({ parsed, fileName, onClose }: { parsed: ParsedImport; fileName: string; onClose: () => void }) {
  const space = useSession((s) => s.space);
  const isDemoSpace = space === 'demo';
  const incoming = useMemo(() => prepareIncoming(parsed, currentDataset()), [parsed]);
  const created = useMemo(() => pendingNewReferences(incoming), [incoming]);
  const plan = useMemo(() => analyzeImport(currentDataset(), incoming, parsed.blobs.size), [incoming, parsed]);
  const isFullBackup = parsed.kind === 'zip' || parsed.kind === 'encrypted' || (parsed.kind === 'json' && !!parsed.dataset.profile);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [skipDup, setSkipDup] = useState(true);
  const [importProfile, setImportProfile] = useState(false);
  const [busy, setBusy] = useState(false);
  const total = Object.values(plan.collections).reduce((a, c) => a + c.incoming, 0);
  const blobBytes = Array.from(parsed.blobs.values()).reduce((a, b) => a + b.bytes.byteLength, 0);
  const realIntoDemo = isDemoSpace && !parsed.dataset.isDemo;
  const demoIntoPrivate = !isDemoSpace && parsed.dataset.isDemo;

  const run = async () => {
    if (realIntoDemo) {
      const ok = await confirmDialog({
        title: 'Importar no espaço de demonstração?',
        description: 'O espaço de demonstração NÃO é criptografado e serve apenas para testes. Para guardar memórias reais, vá ao seu cofre privado e importe lá.',
        confirmLabel: 'Importar mesmo assim (dados de teste)',
        tone: 'danger',
      });
      if (!ok) return;
    }
    if (mode === 'replace') {
      const ok = await confirmDialog({
        title: 'Substituir todos os dados deste espaço?',
        description: 'Tudo o que existe neste espaço (memórias, mídias, pessoas, medidas…) será apagado e trocado pelo conteúdo do arquivo. Faça um backup antes, se tiver dúvida.',
        confirmLabel: 'Substituir',
        tone: 'danger',
        requireText: 'SUBSTITUIR',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const adapter = getActiveAdapter();
      const res = await applyImport(adapter, currentDataset(), incoming, parsed.blobs, { mode, skipContentDuplicates: skipDup, importProfile });
      useData.getState().hydrate(await loadDataset(adapter), isDemoSpace);
      await recordBackup(adapter, {
        at: new Date().toISOString(),
        kind: parsed.kind === 'encrypted' ? 'encrypted' : parsed.kind,
        events: parsed.dataset.events.length,
        media: res.blobs,
        size: blobBytes,
      }).catch(() => undefined);
      toast({
        kind: 'success',
        title: mode === 'replace' ? 'Dados restaurados' : 'Importação concluída',
        description: `${pluralize(res.written, 'registro gravado', 'registros gravados')}${res.blobs ? `, ${pluralize(res.blobs, 'arquivo de mídia', 'arquivos de mídia')}` : ''}.`,
      });
      onClose();
    } catch (err) {
      toast({ kind: 'error', title: 'A importação falhou', description: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Revisar antes de importar"
      description={`${fileName} · ${parsed.kind === 'encrypted' ? 'backup criptografado' : parsed.kind === 'zip' ? 'backup ZIP' : parsed.kind.toUpperCase()}${parsed.manifest ? ` · criado em ${new Date(parsed.manifest.createdAt).toLocaleString('pt-BR')}` : ''}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant={mode === 'replace' ? 'danger' : 'primary'} onClick={() => void run()} disabled={busy || total === 0}>
            {busy ? 'Gravando…' : mode === 'replace' ? 'Substituir dados' : 'Importar'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {realIntoDemo && (
          <p className="flex gap-2 rounded-2xl border border-terracotta/60 bg-terracotta/10 p-3 text-sm text-ink">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-terracotta-deep" />
            Você está no modo demonstração (sem criptografia). Memórias reais devem ser importadas no cofre privado.
          </p>
        )}
        {demoIntoPrivate && (
          <p className="flex gap-2 rounded-2xl border border-honey/70 bg-honey/15 p-3 text-sm text-ink">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-honey-deep" />
            Este arquivo contém dados de demonstração (fictícios). Importá-los vai misturá-los às suas memórias reais.
          </p>
        )}
        {parsed.warnings.map((w) => (
          <p key={w} className="flex gap-2 rounded-2xl border border-honey/70 bg-honey/15 p-3 text-sm text-ink">
            <FileWarning className="mt-0.5 size-4 shrink-0 text-honey-deep" />
            {w}
          </p>
        ))}

        <div className="overflow-hidden rounded-2xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-semibold">Coleção</th>
                <th className="px-3 py-2 text-right font-semibold">No arquivo</th>
                <th className="px-3 py-2 text-right font-semibold">Novos</th>
                <th className="px-3 py-2 text-right font-semibold">Atualizados</th>
                <th className="px-3 py-2 text-right font-semibold">Iguais</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(plan.collections) as CollectionName[])
                .filter((c) => plan.collections[c].incoming > 0)
                .map((c) => {
                  const p = plan.collections[c];
                  return (
                    <tr key={c} className="border-t border-line">
                      <td className="px-3 py-2 text-ink">{COLLECTION_LABELS[c]}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{p.incoming}</td>
                      <td className="px-3 py-2 text-right text-sage-deep tabular-nums">{p.added}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{p.updated + p.olderIgnored}</td>
                      <td className="px-3 py-2 text-right text-ink-faint tabular-nums">{p.identical}</td>
                    </tr>
                  );
                })}
              {parsed.blobs.size > 0 && (
                <tr className="border-t border-line">
                  <td className="px-3 py-2 text-ink">Arquivos de mídia</td>
                  <td className="px-3 py-2 text-right tabular-nums" colSpan={4}>
                    {parsed.blobs.size} · {formatBytes(blobBytes)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {total === 0 && <p className="text-sm text-ink-soft">Nenhum registro válido foi encontrado no arquivo.</p>}

        {parsed.rejected.length > 0 && (
          <Disclosure
            summary={
              <span className="text-terracotta-deep dark:text-terracotta">
                {pluralize(parsed.rejected.length, 'registro inválido será ignorado', 'registros inválidos serão ignorados')}
              </span>
            }
          >
            <ul className="max-h-48 space-y-1 overflow-auto text-xs text-ink-soft">
              {parsed.rejected.slice(0, 200).map((r, i) => (
                <li key={i}>
                  <strong>{r.collection}</strong> #{r.index}: {r.message}
                </li>
              ))}
            </ul>
          </Disclosure>
        )}

        {(created.people.length > 0 || created.categories.length > 0) && (
          <p className="text-sm text-ink-soft">
            Serão criadas automaticamente: {created.people.length > 0 && <>pessoas {created.people.map((p) => `“${p}”`).join(', ')}</>}
            {created.people.length > 0 && created.categories.length > 0 && '; '}
            {created.categories.length > 0 && <>categorias {created.categories.map((p) => `“${p}”`).join(', ')}</>}.
          </p>
        )}

        <div className="space-y-3 rounded-2xl border border-line bg-surface-2/50 p-4">
          <Segmented<'merge' | 'replace'>
            ariaLabel="Modo de importação"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'merge', label: 'Mesclar com o que já existe' },
              { value: 'replace', label: 'Substituir tudo' },
            ]}
          />
          <p className="text-xs text-ink-soft">
            {mode === 'merge'
              ? 'Mesclar adiciona o que é novo e atualiza registros com o mesmo identificador (a versão editada mais recentemente prevalece). Nada é apagado.'
              : isFullBackup
                ? 'Substituir apaga este espaço e restaura exatamente o conteúdo do backup.'
                : 'Atenção: este arquivo não parece um backup completo. Substituir apagará o que não estiver nele.'}
          </p>
          {mode === 'merge' && plan.duplicateEvents.length > 0 && (
            <Switch
              checked={skipDup}
              onChange={setSkipDup}
              label={`Ignorar ${pluralize(plan.duplicateEvents.length, 'provável duplicado', 'prováveis duplicados')}`}
              description="Memórias novas com a mesma data e o mesmo título de uma já existente."
            />
          )}
          {mode === 'merge' && plan.profileChange && (
            <Switch checked={importProfile} onChange={setImportProfile} label="Usar também o perfil do arquivo" description="Nome, data de nascimento e foto principal." />
          )}
        </div>

        {plan.duplicateEvents.length > 0 && (
          <Disclosure summary={`Prováveis duplicados (${plan.duplicateEvents.length})`}>
            <ul className="space-y-1 text-xs text-ink-soft">
              {plan.duplicateEvents.slice(0, 50).map((d) => (
                <li key={d.incoming.id}>
                  “{d.incoming.title}” · {formatEventDate(d.incoming, 'short')}
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
        {total > 0 && parsed.rejected.length === 0 && parsed.warnings.length === 0 && (
          <p className="flex items-center gap-2 text-sm text-sage-deep">
            <CheckCircle2 className="size-4" /> Arquivo válido.
          </p>
        )}
      </div>
    </Modal>
  );
}
