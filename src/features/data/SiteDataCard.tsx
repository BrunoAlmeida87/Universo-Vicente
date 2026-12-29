import { useState } from 'react';
import { Download, Globe, RefreshCw, RotateCcw, WifiOff } from 'lucide-react';
import { Button, Card, SectionTitle } from '@/components/ui/primitives';
import { useSession } from '@/stores/session';
import { useData } from '@/stores/data';
import { confirmDialog, toast } from '@/stores/ui';
import { formatShortDate } from '@/lib/dates';
import { SITE_DATA_FILE } from '@/services/siteData';

/** Origem dos dados no espaço do site: o arquivo publicado, a última leitura e o que fazer com as edições locais. */
export function SiteDataCard({ onExportJSON }: { onExportJSON: () => void }) {
  const sync = useSession((s) => s.siteSync);
  const offline = useSession((s) => s.siteOffline);
  const refresh = useSession((s) => s.refreshSiteData);
  const reset = useSession((s) => s.resetSite);
  const events = useData((s) => s.events);
  const [busy, setBusy] = useState<null | 'refresh' | 'reset'>(null);
  // Memórias vindas do arquivo não têm data de atualização; as criadas ou editadas aqui têm.
  const edited = events.filter((e) => e.updatedAt).length;

  const run = async (kind: 'refresh' | 'reset', task: () => Promise<void>) => {
    setBusy(kind);
    try {
      await task();
    } catch (err) {
      toast({ kind: 'error', title: 'Não foi possível ler os dados do site', description: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section>
      <SectionTitle eyebrow="Origem" title="Dados do site" />
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-sky/40 text-navy-900">
            <Globe className="size-5" />
          </span>
          <div className="min-w-0 space-y-1 text-sm text-ink-soft">
            <p>
              Os dados do Vicente vêm do arquivo <code className="rounded bg-surface-2 px-1 text-ink">{SITE_DATA_FILE}</code>, publicado junto com o site: qualquer pessoa com o
              link pode vê-los. A cada abertura, o site confere se o arquivo mudou e acrescenta o que é novo, sem apagar o que foi editado aqui.
            </p>
            <p className="text-ink">
              {sync
                ? `Última leitura do arquivo: ${new Date(sync.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}${sync.asOf ? ` · dados de ${formatShortDate(sync.asOf)}` : ''}.`
                : 'O arquivo de dados ainda não foi lido neste navegador.'}
            </p>
            {offline && (
              <p className="flex items-center gap-1.5 text-ink">
                <WifiOff className="size-4 shrink-0" /> Sem conexão nesta abertura: mostrando os dados já guardados neste navegador.
              </p>
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface-2/60 p-4 text-sm text-ink-soft">
          <p className="font-semibold text-ink">O que você cria ou edita aqui fica só neste navegador.</p>
          <p className="mt-1">
            Para que uma correção apareça para todos, baixe os dados em JSON e substitua o arquivo <code className="text-ink">public/{SITE_DATA_FILE}</code> no repositório do
            GitHub.
            {edited > 0 && ` Neste navegador, ${edited === 1 ? '1 memória foi criada ou editada' : `${edited} memórias foram criadas ou editadas`}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={<RefreshCw className="size-4" />} onClick={() => void run('refresh', refresh)} disabled={!!busy}>
            {busy === 'refresh' ? 'Buscando…' : 'Buscar atualizações'}
          </Button>
          <Button icon={<Download className="size-4" />} onClick={onExportJSON} disabled={!!busy}>
            Baixar dados em JSON
          </Button>
          <Button
            variant="ghost"
            icon={<RotateCcw className="size-4" />}
            disabled={!!busy}
            onClick={async () => {
              const ok = await confirmDialog({
                title: 'Descartar as edições deste navegador?',
                description:
                  'Tudo o que foi criado, editado ou excluído neste navegador (inclusive fotos e configurações de dados) será apagado, e os dados voltam a ser exatamente os do arquivo do site. Baixe um backup antes se quiser guardar algo.',
                confirmLabel: 'Descartar e recarregar',
                tone: 'danger',
              });
              if (!ok) return;
              await run('reset', reset);
              toast({ kind: 'success', title: 'Dados recarregados do arquivo do site' });
            }}
          >
            Descartar edições deste navegador
          </Button>
        </div>
      </Card>
    </section>
  );
}
