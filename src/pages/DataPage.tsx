import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import {
  Archive,
  Bot,
  Braces,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  HardDrive,
  History,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Field, Input, SectionTitle, Switch } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { EmptyState } from '@/components/ui/feedback';
import { ImportReview } from '@/features/data/ImportReview';
import { SiteDataCard } from '@/features/data/SiteDataCard';
import { useData, currentDataset } from '@/stores/data';
import { useSession } from '@/stores/session';
import { useFilters } from '@/stores/filters';
import { confirmDialog, toast, useUI } from '@/stores/ui';
import { formatShortDate } from '@/lib/dates';
import { useActiveEvents, useBirthDate, useCategoryMap, useFilteredEvents, usePeopleMap, useCategories, useActivePeople } from '@/hooks/useAppData';
import { getActiveAdapter } from '@/services/repository';
import {
  backupFileName,
  backupHistory,
  buildBackupZip,
  cleanOrphanBlobs,
  datasetToJSON,
  downloadBytes,
  encryptBackup,
  parseImportFile,
  PasswordRequiredError,
  recordBackup,
  type BackupRecord,
  type ParsedImport,
} from '@/services/backup';
import { csvTemplate, eventsToCSV } from '@/services/csv';
import { exportEventsPdf } from '@/services/pdf';
import { draftBlobIds } from '@/services/drafts';
import { WrongPasswordError, passwordStrength } from '@/services/crypto/crypto';
import { formatBytes } from '@/services/media/processing';
import { deleteStoredMedia } from '@/components/media/MediaUploader';
import { datasetSchema, eventSchema } from '@/domain/schema';
import { countActiveFilters, filterChips } from '@/lib/filters';
import { formatEventDate } from '@/domain/events';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';

function ActionCard({ icon: Icon, title, description, children, tone }: { icon: typeof Archive; title: string; description: string; children: React.ReactNode; tone?: string }) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: `${tone ?? '#A8C8E8'}66`, color: '#243B53' }}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-lg text-ink">{title}</h3>
          <p className="mt-0.5 text-sm text-ink-soft">{description}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-1 flex-wrap items-end gap-2">{children}</div>
    </Card>
  );
}

function PasswordModal({ open, mode, onClose, onSubmit }: { open: boolean; mode: 'create' | 'open'; onClose: () => void; onSubmit: (password: string) => void }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [ack, setAck] = useState(false);
  useEffect(() => {
    if (!open) {
      setPw('');
      setPw2('');
      setAck(false);
    }
  }, [open]);
  const strength = passwordStrength(pw);
  const ok = mode === 'open' ? pw.length > 0 : pw.length >= 8 && pw === pw2 && ack;
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={mode === 'create' ? 'Senha do backup criptografado' : 'Backup criptografado'}
      description={
        mode === 'create' ? 'O arquivo só poderá ser aberto com esta senha. Guarde-a: sem ela, não há como recuperar o backup.' : 'Informe a senha usada ao criar este backup.'
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={!ok} onClick={() => onSubmit(pw)}>
            {mode === 'create' ? 'Criar backup' : 'Abrir'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSubmit(pw);
        }}
      >
        <Field label="Senha">
          <Input type="password" autoComplete={mode === 'create' ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </Field>
        {mode === 'create' && (
          <>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${(strength.score / 4) * 100}%`, backgroundColor: ['#E5B5B5', '#DF9678', '#F2CE78', '#A8C5AD', '#3F6B4A'][strength.score] }}
              />
            </div>
            <p className="-mt-2 text-xs text-ink-faint">{strength.label}</p>
            <Field label="Confirme a senha" error={pw2 && pw !== pw2 ? 'As senhas não coincidem.' : null}>
              <Input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </Field>
            <Switch
              checked={ack}
              onChange={setAck}
              label="Entendo que sem esta senha o backup não pode ser recuperado"
              description="Não existe recuperação de senha: nem o aplicativo nem ninguém consegue abrir o arquivo sem ela."
            />
          </>
        )}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}

function trashLabel(item: object): string {
  const r = item as { word?: string; title?: string; name?: string; date?: string | null; id: string };
  return r.word ?? r.title ?? r.name ?? (r.date ? `Medida de ${r.date}` : r.id);
}

function chatGptPrompt(categories: Array<{ id: string; label: string }>, schemaJson: string) {
  return `Você vai me ajudar a transformar lembranças em registros para o aplicativo "Universo Vicente".

Regras:
- Responda SOMENTE com um JSON válido no formato {"format":"universo-vicente","schemaVersion":1,"events":[...]}.
- Use datas no formato AAAA-MM-DD. Se a data não for exata, use "datePrecision": "approximate", "month", "year" ou "unknown" (com "date": null). Nunca invente datas.
- Não invente fatos, habilidades, diagnósticos ou interpretações. Copie o relato original em "originalReport".
- Separe: "description" (o fato observado), "parentNotes" (sentimentos dos pais) e "developmentNotes" (interpretações, somente se eu escrever).
- Use apenas estes ids de categoria: ${categories.map((c) => `${c.id} (${c.label})`).join(', ')}.
- Em "people", use nomes como texto; eu reviso depois.
- Não inclua "id": o aplicativo gera os identificadores.
- "importance" de 1 a 5; "isFirstTime": true só quando eu disser que foi a primeira vez.

JSON Schema de referência:
${schemaJson}

Minhas lembranças:
`;
}

export default function DataPage() {
  const space = useSession((s) => s.space);
  const isDemo = space === 'demo';
  const allEvents = useData((s) => s.events);
  const activeEvents = useActiveEvents();
  const filtered = useFilteredEvents();
  const filter = useFilters((s) => s.filter);
  const categories = useCategories(true);
  const people = useActivePeople();
  const catMap = useCategoryMap();
  const peopleMap = usePeopleMap();
  const birthDate = useBirthDate();
  const profile = useData((s) => s.profile);
  const discreet = useUI((s) => s.discreet);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pwMode, setPwMode] = useState<null | 'create' | 'open'>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<{ data: ParsedImport; name: string } | null>(null);
  const [history, setHistory] = useState<BackupRecord[]>([]);
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [blobBytes, setBlobBytes] = useState<number | null>(null);
  const [withDetails, setWithDetails] = useState(true);
  const [onlyFiltered, setOnlyFiltered] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);

  const refreshStorage = async () => {
    const adapter = getActiveAdapter();
    setHistory(await backupHistory(adapter));
    setBlobBytes(await adapter.blobBytes());
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      setEstimate({ usage: est.usage ?? 0, quota: est.quota ?? 0 });
    }
    if (navigator.storage?.persisted) setPersisted(await navigator.storage.persisted());
  };
  useEffect(() => {
    void refreshStorage().catch(() => undefined);
  }, []);

  const filterActive = countActiveFilters(filter) > 0;
  const exportEvents = onlyFiltered ? filtered : activeEvents;
  const allWords = useData((s) => s.words);
  const allGrowth = useData((s) => s.growth);
  const allLetters = useData((s) => s.letters);
  const allStories = useData((s) => s.stories);
  const allPeople = useData((s) => s.people);
  const trash = {
    events: allEvents.filter((e) => e.deletedAt),
    words: allWords.filter((w) => w.deletedAt),
    growth: allGrowth.filter((g) => g.deletedAt),
    letters: allLetters.filter((l) => l.deletedAt),
    stories: allStories.filter((l) => l.deletedAt),
    people: allPeople.filter((l) => l.deletedAt),
  };
  const trashCount = Object.values(trash).reduce((a, l) => a + l.length, 0);
  const lastBackup = history.find((h) => h.direction !== 'import' && (h.kind === 'zip' || h.kind === 'encrypted'));
  // No site, sem edições nem fotos neste navegador, tudo já está no arquivo publicado: não há o que perder.
  const hasLocalWork = allEvents.some((e) => e.updatedAt) || (blobBytes ?? 0) > 0;
  const backupWarning = !lastBackup && !isDemo && hasLocalWork;

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      toast({ kind: 'error', title: 'Não foi possível concluir', description: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  };

  const doZip = (password?: string) =>
    run(password ? 'enc' : 'zip', async () => {
      const adapter = getActiveAdapter();
      const ds = currentDataset();
      const { bytes, manifest } = await buildBackupZip(adapter, ds);
      const out = password ? await encryptBackup(bytes, password) : bytes;
      downloadBytes(out, backupFileName(password ? 'uvbackup' : 'zip', isDemo), password ? 'application/octet-stream' : 'application/zip');
      await recordBackup(adapter, {
        at: manifest.createdAt,
        direction: 'export',
        kind: password ? 'encrypted' : 'zip',
        events: ds.events.length,
        media: manifest.media.length,
        size: out.byteLength,
      });
      await refreshStorage();
      toast({
        kind: 'success',
        title: 'Backup criado',
        description: `${pluralize(ds.events.length, 'memória', 'memórias')} e ${pluralize(manifest.media.length, 'arquivo', 'arquivos')} · ${formatBytes(out.byteLength)}. Guarde-o em um lugar seguro.`,
      });
    });

  const openFile = (file: File, password?: string) =>
    run('import', async () => {
      try {
        const data = await parseImportFile(file, { password, csv: { categories, people } });
        setParsed({ data, name: file.name });
        setPendingFile(null);
        setPwMode(null);
      } catch (err) {
        if (err instanceof PasswordRequiredError) {
          setPendingFile(file);
          setPwMode('open');
          return;
        }
        if (err instanceof WrongPasswordError) {
          toast({ kind: 'error', title: 'Senha incorreta', description: 'Não foi possível abrir o backup com essa senha.' });
          return;
        }
        throw err;
      }
    });

  const exportJSON = () => {
    const ds = currentDataset();
    if (onlyFiltered) ds.events = filtered;
    downloadBytes(datasetToJSON(ds), backupFileName('json', isDemo).replace('backup', onlyFiltered ? 'filtrado' : 'dados'), 'application/json');
    void recordBackup(getActiveAdapter(), { at: new Date().toISOString(), direction: 'export', kind: 'json', events: ds.events.length, media: 0, size: 0 }).then(refreshStorage);
  };
  const exportCSV = () => downloadBytes(eventsToCSV(exportEvents), backupFileName('csv', isDemo).replace('backup', 'memorias'), 'text/csv;charset=utf-8');
  const exportPDF = () =>
    run('pdf', async () => {
      const chips = filterChips(filter, { categories, people }).map((c) => c.label);
      const blob = await exportEventsPdf({
        title: profile.bookTitle || 'Memórias',
        childName: profile.displayName,
        birthDate,
        events: exportEvents,
        categories: catMap,
        people: peopleMap,
        filterSummary: onlyFiltered && chips.length ? chips.join(' · ') : undefined,
        withDetails,
        hideSensitive: discreet,
      });
      downloadBytes(new Uint8Array(await blob.arrayBuffer()), backupFileName('pdf', isDemo).replace('backup', 'memorias'), 'application/pdf');
    });

  const schemaJson = () => JSON.stringify(z.toJSONSchema(datasetSchema, { io: 'input', unrepresentable: 'any' }), null, 2);

  const persist = async () => {
    if (!navigator.storage?.persist) return toast({ kind: 'info', title: 'Este navegador não permite solicitar armazenamento persistente' });
    const ok = await navigator.storage.persist();
    setPersisted(ok);
    toast({
      kind: ok ? 'success' : 'info',
      title: ok ? 'Armazenamento persistente ativado' : 'O navegador não concedeu armazenamento persistente',
      description: ok ? 'O navegador não apagará estes dados automaticamente para liberar espaço.' : 'Instalar o aplicativo (PWA) costuma ajudar. Faça backups regulares.',
    });
  };

  const cleanOrphans = () =>
    run('orphans', async () => {
      const res = await cleanOrphanBlobs(getActiveAdapter(), currentDataset(), await draftBlobIds());
      await refreshStorage();
      toast({
        kind: 'success',
        title: res.removed ? `${pluralize(res.removed, 'arquivo órfão removido', 'arquivos órfãos removidos')}` : 'Nenhum arquivo órfão',
        description: res.removed ? `${formatBytes(res.bytes)} liberados.` : undefined,
      });
    });

  const emptyTrash = async () => {
    const ok = await confirmDialog({
      title: 'Esvaziar a lixeira?',
      description: `${pluralize(trashCount, 'item será apagado', 'itens serão apagados')} definitivamente, junto com suas fotos, vídeos e áudios.`,
      confirmLabel: 'Apagar definitivamente',
      tone: 'danger',
    });
    if (!ok) return;
    const { removeHard } = useData.getState();
    for (const e of trash.events) {
      for (const m of e.media) await deleteStoredMedia(m).catch(() => undefined);
      await removeHard('events', e.id);
    }
    for (const c of ['words', 'growth', 'letters', 'stories', 'people'] as const) for (const item of trash[c]) await removeHard(c, item.id);
    toast({ kind: 'success', title: 'Lixeira esvaziada' });
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Cuidar"
        title="Backup e dados"
        description={
          isDemo
            ? 'A demonstração usa dados fictícios, guardados só neste navegador.'
            : 'Os dados do Vicente vêm do arquivo publicado com o site. O que você cria ou edita aqui fica guardado neste navegador: faça backups das fotos e edições que ainda não estão no arquivo.'
        }
      />
      <div className="space-y-10 px-4 sm:px-6 lg:px-10">
        {space === 'site' && <SiteDataCard onExportJSON={exportJSON} />}

        {/* Resumo */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: 'memórias', value: activeEvents.length },
            { label: 'mídias armazenadas', value: blobBytes === null ? '…' : formatBytes(blobBytes) },
            { label: 'espaço usado no navegador', value: estimate ? formatBytes(estimate.usage) : '—' },
            { label: 'último backup', value: lastBackup ? new Date(lastBackup.at).toLocaleDateString('pt-BR') : 'nunca' },
          ].map((k) => (
            <Card key={k.label} className="p-4">
              <p className={cn('font-display text-2xl text-ink', k.value === 'nunca' && backupWarning && 'text-terracotta-deep dark:text-terracotta')}>{k.value}</p>
              <p className="text-xs font-semibold text-ink-faint">{k.label}</p>
            </Card>
          ))}
        </section>

        <section>
          <SectionTitle
            eyebrow="Proteção"
            title="Backup completo"
            description="Inclui memórias, pessoas, palavras, medidas, cartas, configurações de dados e todas as fotos, vídeos e áudios."
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <ActionCard
              icon={Lock}
              tone="#B8A6D9"
              title="Backup com senha (.uvbackup)"
              description="Opcional. Um único arquivo protegido por uma senha que você escolhe (AES-256-GCM). Sem a senha, ninguém o abre."
            >
              <Button icon={<ShieldCheck className="size-4" />} onClick={() => setPwMode('create')} disabled={!!busy}>
                {busy === 'enc' ? 'Criando…' : 'Criar backup com senha'}
              </Button>
            </ActionCard>
            <ActionCard
              icon={Archive}
              tone="#A8C8E8"
              title="Backup aberto (.zip)"
              description="Arquivo ZIP com os dados em JSON e as fotos, vídeos e áudios em uma pasta. Sem senha: quem tiver o arquivo vê tudo."
            >
              <Button variant="primary" icon={<Download className="size-4" />} onClick={() => void doZip()} disabled={!!busy}>
                {busy === 'zip' ? 'Criando…' : 'Baixar ZIP'}
              </Button>
            </ActionCard>
          </div>
          <p className="mt-3 text-xs text-ink-faint">
            Os backups ficam no aparelho onde foram baixados. Este aplicativo não sincroniza edições entre aparelhos: o que é editado num navegador fica nele. Para levar edições e
            fotos a outro aparelho, restaure um backup nele.
          </p>
        </section>

        <section>
          <SectionTitle
            eyebrow="Trazer dados"
            title="Restaurar ou importar"
            description="Aceita backup criptografado (.uvbackup), backup ZIP, JSON no formato do aplicativo ou CSV de memórias. Você revisa tudo antes de gravar."
          />
          <div
            className="flex flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed border-line-strong bg-surface/70 px-6 py-10 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) void openFile(f);
            }}
          >
            <Upload className="size-7 text-ink-faint" />
            <p className="text-sm text-ink-soft">Arraste o arquivo aqui ou</p>
            <Button variant="primary" onClick={() => fileRef.current?.click()} disabled={busy === 'import'}>
              {busy === 'import' ? 'Lendo arquivo…' : 'Escolher arquivo'}
            </Button>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".uvbackup,.zip,.json,.csv,application/json,text/csv,application/zip"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void openFile(f);
                e.target.value = '';
              }}
            />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <ActionCard icon={FileSpreadsheet} tone="#A8C5AD" title="Modelo de planilha" description="CSV com todas as colunas e uma linha de exemplo. Listas separadas por “|”.">
              <Button size="sm" icon={<Download className="size-4" />} onClick={() => downloadBytes(csvTemplate(), 'universo-vicente-modelo.csv', 'text/csv;charset=utf-8')}>
                Baixar modelo CSV
              </Button>
            </ActionCard>
            <ActionCard icon={Braces} tone="#F2CE78" title="JSON Schema" description="Descrição formal do formato, para validar arquivos ou orientar ferramentas.">
              <Button size="sm" icon={<Download className="size-4" />} onClick={() => downloadBytes(schemaJson(), 'universo-vicente.schema.json', 'application/schema+json')}>
                Baixar JSON Schema
              </Button>
            </ActionCard>
            <ActionCard
              icon={Bot}
              tone="#DF9678"
              title="Preparar com o ChatGPT"
              description="Instruções prontas para transformar relatos em JSON importável. Revise tudo antes de importar."
            >
              <Button size="sm" icon={<Sparkles className="size-4" />} onClick={() => setPromptOpen(true)}>
                Ver instruções
              </Button>
            </ActionCard>
          </div>
        </section>

        <section>
          <SectionTitle eyebrow="Levar dados" title="Exportar" />
          <div className="mb-4 flex flex-wrap gap-4">
            <Switch
              checked={onlyFiltered}
              onChange={setOnlyFiltered}
              label={filterActive ? `Somente as ${filtered.length} memórias filtradas` : 'Somente memórias filtradas'}
              description={filterActive ? undefined : 'Nenhum filtro ativo no momento.'}
              disabled={!filterActive}
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <ActionCard icon={FileJson} title="JSON" description="Dados completos (ou memórias filtradas) no formato versionado do aplicativo, sem as mídias.">
              <Button size="sm" icon={<Download className="size-4" />} onClick={exportJSON}>
                Exportar JSON
              </Button>
            </ActionCard>
            <ActionCard
              icon={FileSpreadsheet}
              tone="#A8C5AD"
              title="CSV"
              description={`${pluralize(exportEvents.length, 'memória', 'memórias')} em planilha (Excel, Numbers, Google Planilhas).`}
            >
              <Button size="sm" icon={<Download className="size-4" />} onClick={exportCSV}>
                Exportar CSV
              </Button>
            </ActionCard>
            <ActionCard icon={FileText} tone="#E5B5B5" title="PDF" description="Relatório com capa, tabela e, opcionalmente, os relatos completos.">
              <div className="w-full">
                <Switch checked={withDetails} onChange={setWithDetails} label="Incluir relatos completos" />
              </div>
              <Button size="sm" icon={<Download className="size-4" />} onClick={() => void exportPDF()} disabled={busy === 'pdf'}>
                {busy === 'pdf' ? 'Gerando…' : 'Exportar PDF'}
              </Button>
            </ActionCard>
          </div>
          {discreet && <p className="mt-2 text-xs text-ink-faint">Modo discreto ativo: os locais não aparecem no PDF.</p>}
        </section>

        <section>
          <SectionTitle
            eyebrow="Recuperar"
            title={`Lixeira${trashCount ? ` · ${trashCount}` : ''}`}
            action={
              trashCount > 0 && (
                <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={() => void emptyTrash()}>
                  Esvaziar
                </Button>
              )
            }
          />
          {trashCount === 0 ? (
            <EmptyState compact kind="moon" title="A lixeira está vazia" description="Itens excluídos ficam aqui até você restaurá-los ou apagá-los definitivamente." />
          ) : (
            <Card className="divide-y divide-line">
              {trash.events.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{e.title}</span>
                    <span className="text-xs text-ink-faint">
                      {formatEventDate(e, 'short')} · excluída em {new Date(e.deletedAt!).toLocaleDateString('pt-BR')}
                    </span>
                  </span>
                  <Button size="sm" icon={<RotateCcw className="size-3.5" />} onClick={() => void useData.getState().restore('events', e.id)}>
                    Restaurar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (
                        !(await confirmDialog({
                          title: 'Apagar definitivamente?',
                          description: `“${e.title}” e suas mídias serão apagadas para sempre.`,
                          confirmLabel: 'Apagar',
                          tone: 'danger',
                        }))
                      )
                        return;
                      for (const m of e.media) await deleteStoredMedia(m).catch(() => undefined);
                      await useData.getState().removeHard('events', e.id);
                    }}
                  >
                    Apagar
                  </Button>
                </div>
              ))}
              {(['words', 'growth', 'letters', 'stories', 'people'] as const).flatMap((c) =>
                trash[c].map((item) => (
                  <div key={`${c}-${item.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0 flex-1 truncate text-ink">
                      <span className="mr-2 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-soft">
                        {{ words: 'palavra', growth: 'medida', letters: 'carta', stories: 'história', people: 'pessoa' }[c]}
                      </span>
                      {trashLabel(item)}
                    </span>
                    <Button size="sm" icon={<RotateCcw className="size-3.5" />} onClick={() => void useData.getState().restore(c, item.id)}>
                      Restaurar
                    </Button>
                  </div>
                )),
              )}
            </Card>
          )}
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <ActionCard
            icon={HardDrive}
            tone="#A8C5AD"
            title="Armazenamento do navegador"
            description={
              estimate
                ? `${formatBytes(estimate.usage)} usados de ${formatBytes(estimate.quota)} disponíveis para este site.`
                : 'Informações de armazenamento indisponíveis neste navegador.'
            }
          >
            <Button size="sm" variant={persisted ? 'subtle' : 'secondary'} icon={<ShieldCheck className="size-4" />} onClick={() => void persist()} disabled={persisted === true}>
              {persisted ? 'Armazenamento persistente ativo' : 'Pedir armazenamento persistente'}
            </Button>
            <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => void cleanOrphans()} disabled={busy === 'orphans'}>
              Limpar mídias órfãs
            </Button>
          </ActionCard>
          <ActionCard
            icon={History}
            tone="#F2CE78"
            title="Histórico"
            description={history.length ? 'Backups, exportações e importações feitos neste espaço.' : 'Nenhum backup registrado neste espaço.'}
          >
            {history.length > 0 && (
              <ul className="w-full space-y-1 text-xs text-ink-soft">
                {history.slice(0, 8).map((h) => (
                  <li key={h.at + h.kind + (h.direction ?? '')}>
                    <div className="flex justify-between gap-2">
                      <span>
                        {new Date(h.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {h.direction === 'import' ? 'importação ' : ''}
                        {{ zip: 'ZIP', encrypted: 'criptografado', json: 'JSON', csv: 'CSV', pdf: 'PDF' }[h.kind]}
                      </span>
                      <span className="tabular-nums">
                        {h.summary ? `+${h.summary.added} · ${h.summary.updated} atual. · ${h.summary.kept} mantidos` : `${h.events} mem.`}
                        {h.size ? ` · ${formatBytes(h.size)}` : ''}
                      </span>
                    </div>
                    {h.notes && h.notes.length > 0 && (
                      <details className="mt-0.5 text-ink-faint">
                        <summary className="cursor-pointer">Notas do arquivo{h.asOf ? ` (referência ${formatShortDate(h.asOf)})` : ''}</summary>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {h.notes.map((n) => (
                            <li key={n}>{n}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </ActionCard>
        </section>
      </div>

      <PasswordModal
        open={pwMode !== null}
        mode={pwMode ?? 'create'}
        onClose={() => {
          setPwMode(null);
          setPendingFile(null);
        }}
        onSubmit={(pw) => {
          if (pwMode === 'create') {
            setPwMode(null);
            void doZip(pw);
          } else if (pendingFile) void openFile(pendingFile, pw);
        }}
      />
      {parsed && (
        <ImportReview
          parsed={parsed.data}
          fileName={parsed.name}
          onClose={() => {
            setParsed(null);
            void refreshStorage();
          }}
        />
      )}
      <Modal
        open={promptOpen}
        onClose={() => setPromptOpen(false)}
        size="lg"
        title="Instruções para o ChatGPT"
        description="Copie o texto, cole no ChatGPT e acrescente suas lembranças no final. Depois salve a resposta como arquivo .json e importe aqui — você verá uma prévia antes de gravar."
      >
        <p className="mb-3 rounded-2xl border border-honey/70 bg-honey/15 p-3 text-xs text-ink">
          Privacidade: o que você colar no ChatGPT é enviado aos servidores da OpenAI. Evite nomes completos, endereços e informações de saúde; use apelidos.
        </p>
        <textarea
          readOnly
          className="h-72 w-full rounded-2xl border border-line bg-surface-2/60 p-3 font-mono text-[11.5px] text-ink"
          value={chatGptPrompt(categories, JSON.stringify(z.toJSONSchema(eventSchema, { io: 'input', unrepresentable: 'any' })))}
        />
        <div className="mt-3 flex justify-end">
          <Button
            variant="primary"
            icon={<Copy className="size-4" />}
            onClick={() => {
              void navigator.clipboard
                .writeText(chatGptPrompt(categories, JSON.stringify(z.toJSONSchema(eventSchema, { io: 'input', unrepresentable: 'any' }))))
                .then(() => toast({ kind: 'success', title: 'Instruções copiadas' }));
            }}
          >
            Copiar
          </Button>
        </div>
      </Modal>
    </div>
  );
}
