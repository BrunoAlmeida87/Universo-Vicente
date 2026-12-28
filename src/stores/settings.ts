import { create } from 'zustand';
import { DEFAULT_MEDIA_SETTINGS, type MediaSettings } from '@/services/media/processing';
import { getActiveAdapter, hasActiveAdapter } from '@/services/repository';

/** Preferências do espaço (guardadas dentro do espaço — criptografadas no cofre). */
export interface SpaceSettings {
  autoLockMinutes: number; // 0 = somente ao fechar o aplicativo
  media: MediaSettings;
  mapTilesConsent: boolean;
  timelineSort: 'asc' | 'desc';
  swimlaneOrder: string[];
  swimlaneHidden: string[];
  swimlaneCollapsed: string[];
}

export const DEFAULT_SPACE_SETTINGS: SpaceSettings = {
  autoLockMinutes: 15,
  media: DEFAULT_MEDIA_SETTINGS,
  mapTilesConsent: false,
  timelineSort: 'desc',
  swimlaneOrder: [],
  swimlaneHidden: [],
  swimlaneCollapsed: [],
};

interface SettingsState extends SpaceSettings {
  load: () => Promise<void>;
  update: (patch: Partial<SpaceSettings>) => Promise<void>;
  reset: () => void;
}

export const useSettings = create<SettingsState>()((set, get) => ({
  ...DEFAULT_SPACE_SETTINGS,
  load: async () => {
    if (!hasActiveAdapter()) return;
    const stored = await getActiveAdapter().getMeta<Partial<SpaceSettings>>('settings');
    set({ ...DEFAULT_SPACE_SETTINGS, ...(stored ?? {}), media: { ...DEFAULT_MEDIA_SETTINGS, ...(stored?.media ?? {}) } });
  },
  update: async (patch) => {
    set(patch);
    if (!hasActiveAdapter()) return;
    const { load: _l, update: _u, reset: _r, ...values } = { ...get(), ...patch };
    await getActiveAdapter().putMeta('settings', values);
  },
  reset: () => set({ ...DEFAULT_SPACE_SETTINGS }),
}));
