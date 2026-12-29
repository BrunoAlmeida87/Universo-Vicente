import { create } from 'zustand';
import { destroySpace, openDemoSpace, openSiteSpace } from '@/services/storage/spaces';
import { loadDataset, seedDemo, setActiveAdapter } from '@/services/repository';
import { fetchSiteData, lastSiteSync, syncSiteData, type SiteSync } from '@/services/siteData';
import type { StorageAdapter } from '@/services/storage/types';
import { revokeAllBlobUrls } from '@/services/media/mediaCache';
import { useData } from './data';
import { useFilters } from './filters';
import { useSettings } from './settings';
import { toast, useUI } from './ui';

export type SessionStatus = 'booting' | 'ready' | 'error';
export type ActiveSpace = 'site' | 'demo';

const LAST_SPACE_KEY = 'uv:last-space';

interface SessionState {
  status: SessionStatus;
  space: ActiveSpace | null;
  error: string | null;
  /** Última vez que o arquivo de dados do site foi aplicado neste navegador. */
  siteSync: SiteSync | null;
  /** O arquivo de dados não pôde ser lido nesta abertura (sem conexão, por exemplo). */
  siteOffline: boolean;
  boot: () => Promise<void>;
  enterSite: () => Promise<void>;
  enterDemo: (reseed?: boolean) => Promise<void>;
  deleteDemo: () => Promise<void>;
  /** Lê o arquivo de dados de novo e aplica o que mudou. */
  refreshSiteData: () => Promise<void>;
  /** Descarta tudo o que foi editado neste navegador e volta à versão do arquivo. */
  resetSite: () => Promise<void>;
}

async function activate(adapter: StorageAdapter, space: ActiveSpace) {
  setActiveAdapter(adapter);
  const dataset = await loadDataset(adapter);
  useData.getState().hydrate(dataset, space === 'demo');
  await Promise.all([useSettings.getState().load(), useFilters.getState().load()]);
  localStorage.setItem(LAST_SPACE_KEY, space);
}

/**
 * Serializa as transições de espaço (abrir o site, a demonstração…): duas
 * transições simultâneas poderiam fechar o banco no meio de uma leitura.
 */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}
let bootPromise: Promise<void> | null = null;

function teardown() {
  revokeAllBlobUrls();
  setActiveAdapter(null);
  useData.getState().reset();
  useFilters.getState().clear();
  useSettings.getState().reset();
  useUI.getState().openEvent(null);
}

function describeSync(sync: SiteSync): string {
  const parts = [
    sync.added && `${sync.added} ${sync.added === 1 ? 'registro novo' : 'registros novos'}`,
    sync.updated && `${sync.updated} ${sync.updated === 1 ? 'atualizado' : 'atualizados'}`,
    sync.keptLocal && `${sync.keptLocal} ${sync.keptLocal === 1 ? 'editado aqui foi mantido' : 'editados aqui foram mantidos'}`,
  ].filter(Boolean);
  return parts.join(' · ');
}

export const useSession = create<SessionState>()((set) => {
  const enterSiteNow = async ({ force = false, announce = false } = {}) => {
    teardown();
    const adapter = await openSiteSpace();
    const text = await fetchSiteData();
    const previous = await lastSiteSync(adapter);
    let siteSync = previous;
    if (text !== null) {
      try {
        const outcome = await syncSiteData(adapter, text, { force });
        siteSync = outcome.sync;
        const summary = outcome.status === 'applied' ? describeSync(outcome.sync) : '';
        if (outcome.status === 'applied' && outcome.sync.rejected)
          toast({
            kind: 'error',
            title: 'Alguns registros do arquivo de dados foram ignorados',
            description: `${outcome.sync.rejected} registro(s) não puderam ser lidos; os demais foram carregados. Confira o arquivo dados/vicente.json.`,
          });
        // Na primeira visita os dados simplesmente aparecem; depois, cada mudança no arquivo é avisada.
        else if (summary && (previous || announce)) toast({ kind: 'success', title: 'Dados do site atualizados', description: summary });
        else if (announce) toast({ kind: 'info', title: 'Os dados já estão em dia', description: 'O arquivo de dados não mudou desde a última leitura.' });
      } catch (err) {
        console.error(err);
        toast({ kind: 'error', title: 'Não foi possível ler o arquivo de dados do site', description: err instanceof Error ? err.message : String(err) });
      }
    } else if (announce) {
      toast({ kind: 'info', title: 'Sem conexão com o site', description: 'Mostrando os dados já guardados neste navegador.' });
    }
    await activate(adapter, 'site');
    set({ status: 'ready', space: 'site', error: null, siteSync, siteOffline: text === null });
  };

  const enterDemoNow = async (reseed = false) => {
    teardown();
    const adapter = await openDemoSpace();
    const seeded = await adapter.getMeta<string>('demoSeededAt');
    if (!seeded || reseed) await seedDemo(adapter);
    await activate(adapter, 'demo');
    set({ status: 'ready', space: 'demo', error: null });
  };

  const fail = (err: unknown) => {
    console.error(err);
    set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
  };

  return {
    status: 'booting',
    space: null,
    error: null,
    siteSync: null,
    siteOffline: false,

    boot: () => {
      bootPromise ??= serial(async () => {
        try {
          if (localStorage.getItem(LAST_SPACE_KEY) === 'demo') await enterDemoNow();
          else await enterSiteNow();
        } catch (err) {
          fail(err);
        }
      });
      return bootPromise;
    },

    enterSite: () => serial(() => enterSiteNow()),

    enterDemo: (reseed = false) => serial(() => enterDemoNow(reseed)),

    deleteDemo: () =>
      serial(async () => {
        const wasActive = useSession.getState().space === 'demo';
        if (wasActive) teardown();
        await destroySpace('demo');
        if (wasActive) await enterSiteNow();
      }),

    refreshSiteData: () => serial(() => enterSiteNow({ announce: true })),

    resetSite: () =>
      serial(async () => {
        teardown();
        await destroySpace('site');
        await enterSiteNow({ force: true });
      }),
  };
});
