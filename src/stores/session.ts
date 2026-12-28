import { create } from 'zustand';
import { createVault, destroySpace, forgetDeviceKey, hasDeviceKey, openDemoSpace, unlockVault, unlockWithDeviceKey, vaultExists, type SpaceId } from '@/services/storage/spaces';
import { loadDataset, seedDemo, setActiveAdapter, defaultProfile } from '@/services/repository';
import type { StorageAdapter } from '@/services/storage/types';
import type { Profile } from '@/domain/schema';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { revokeAllBlobUrls } from '@/services/media/mediaCache';
import { useData } from './data';
import { useFilters } from './filters';
import { useSettings } from './settings';
import { useUI } from './ui';

export type SessionStatus = 'booting' | 'welcome' | 'locked' | 'ready' | 'error';

const LAST_SPACE_KEY = 'uv:last-space';

interface SessionState {
  status: SessionStatus;
  space: SpaceId | null;
  encrypted: boolean;
  vaultExists: boolean;
  deviceRemembered: boolean;
  error: string | null;
  boot: () => Promise<void>;
  enterDemo: (reseed?: boolean) => Promise<void>;
  createPrivate: (password: string, hint: string | null, profile: Partial<Profile>) => Promise<void>;
  unlock: (password: string, remember: boolean) => Promise<void>;
  lock: () => void;
  leave: () => void;
  goToPrivate: () => Promise<void>;
  deleteDemo: () => Promise<void>;
  forgetDevice: () => Promise<void>;
  deletePrivate: () => Promise<void>;
}

async function activate(adapter: StorageAdapter, space: SpaceId) {
  setActiveAdapter(adapter);
  const dataset = await loadDataset(adapter);
  useData.getState().hydrate(dataset, space === 'demo');
  await Promise.all([useSettings.getState().load(), useFilters.getState().load()]);
  localStorage.setItem(LAST_SPACE_KEY, space);
}

/**
 * Serializa as transições de espaço (abrir demo, desbloquear, bloquear…):
 * duas transições simultâneas poderiam fechar o banco no meio de uma leitura.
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

export const useSession = create<SessionState>()((set, get) => {
  const enterDemoNow = async (reseed = false) => {
    teardown();
    const adapter = await openDemoSpace();
    const seeded = await adapter.getMeta<string>('demoSeededAt');
    if (!seeded || reseed) await seedDemo(adapter);
    await activate(adapter, 'demo');
    set({ status: 'ready', space: 'demo', encrypted: false, error: null });
  };
  return {
    status: 'booting',
    space: null,
    encrypted: false,
    vaultExists: false,
    deviceRemembered: false,
    error: null,

    boot: () => {
      bootPromise ??= serial(async () => {
        try {
          const exists = await vaultExists();
          const last = localStorage.getItem(LAST_SPACE_KEY) as SpaceId | null;
          set({ vaultExists: exists });
          if (last === 'demo') return await enterDemoNow();
          if (exists) {
            if (await hasDeviceKey()) {
              const adapter = await unlockWithDeviceKey();
              if (adapter) {
                await activate(adapter, 'private');
                set({ status: 'ready', space: 'private', encrypted: true, deviceRemembered: true });
                return;
              }
            }
            set({ status: 'locked', space: 'private', encrypted: true });
            return;
          }
          set({ status: 'welcome' });
        } catch (err) {
          console.error(err);
          set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
        }
      });
      return bootPromise;
    },

    enterDemo: (reseed = false) => serial(() => enterDemoNow(reseed)),

    createPrivate: (password, hint, profile) =>
      serial(async () => {
        teardown();
        const adapter = await createVault(password, hint);
        await adapter.putProfile({ ...defaultProfile(), ...profile, isFictional: false, updatedAt: new Date().toISOString() });
        await adapter.putMany('categories', DEFAULT_CATEGORIES);
        await activate(adapter, 'private');
        set({ status: 'ready', space: 'private', encrypted: true, vaultExists: true, error: null, deviceRemembered: false });
      }),

    unlock: (password, remember) =>
      serial(async () => {
        const adapter = await unlockVault(password, remember);
        await activate(adapter, 'private');
        set({ status: 'ready', space: 'private', encrypted: true, error: null, deviceRemembered: remember });
      }),

    lock: () => {
      if (get().space !== 'private') return;
      teardown();
      set({ status: 'locked' });
    },

    leave: () => {
      teardown();
      localStorage.removeItem(LAST_SPACE_KEY);
      set({ status: 'welcome', space: null, encrypted: false });
    },

    goToPrivate: () =>
      serial(async () => {
        teardown();
        const exists = await vaultExists();
        localStorage.setItem(LAST_SPACE_KEY, 'private');
        set({ vaultExists: exists, status: exists ? 'locked' : 'welcome', space: exists ? 'private' : null, encrypted: exists });
      }),

    deleteDemo: () =>
      serial(async () => {
        const wasActive = get().space === 'demo';
        if (wasActive) teardown();
        await destroySpace('demo');
        if (!wasActive) return;
        localStorage.removeItem(LAST_SPACE_KEY);
        set({ status: 'welcome', space: null });
      }),

    forgetDevice: () =>
      serial(async () => {
        await forgetDeviceKey();
        set({ deviceRemembered: false });
      }),

    deletePrivate: () =>
      serial(async () => {
        if (get().space === 'private') teardown();
        await destroySpace('private');
        localStorage.removeItem(LAST_SPACE_KEY);
        set({ status: 'welcome', space: null, vaultExists: false, deviceRemembered: false });
      }),
  };
});
