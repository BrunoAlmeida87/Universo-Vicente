import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemePreference = 'light' | 'dark' | 'system';
export type MotionPreference = 'system' | 'reduce' | 'full';

export interface Toast {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

export interface ConfirmRequest {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  requireText?: string;
}

interface UIState {
  theme: ThemePreference;
  motion: MotionPreference;
  sidebarCollapsed: boolean;
  filterPanelOpen: boolean;
  discreet: boolean;
  toasts: Toast[];
  selectedEventId: string | null;
  quickAddOpen: boolean;
  surpriseOpen: boolean;
  confirmRequest: (ConfirmRequest & { resolve: (ok: boolean) => void }) | null;
  setTheme: (t: ThemePreference) => void;
  setMotion: (m: MotionPreference) => void;
  toggleSidebar: () => void;
  setFilterPanelOpen: (open: boolean) => void;
  setDiscreet: (v: boolean) => void;
  toast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
  openEvent: (id: string | null) => void;
  setQuickAddOpen: (open: boolean) => void;
  setSurpriseOpen: (open: boolean) => void;
  confirm: (req: ConfirmRequest) => Promise<boolean>;
  resolveConfirm: (ok: boolean) => void;
}

export const useUI = create<UIState>()(
  persist(
    (set, get) => ({
      theme: 'system',
      motion: 'system',
      sidebarCollapsed: false,
      filterPanelOpen: false,
      discreet: false,
      toasts: [],
      selectedEventId: null,
      quickAddOpen: false,
      surpriseOpen: false,
      confirmRequest: null,
      setTheme: (theme) => set({ theme }),
      setMotion: (motion) => set({ motion }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setFilterPanelOpen: (filterPanelOpen) => set({ filterPanelOpen }),
      setDiscreet: (discreet) => set({ discreet }),
      toast: (t) => {
        const id = Math.random().toString(36).slice(2);
        set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
        window.setTimeout(() => get().dismissToast(id), t.kind === 'error' ? 8000 : 4500);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
      openEvent: (selectedEventId) => set({ selectedEventId }),
      setQuickAddOpen: (quickAddOpen) => set({ quickAddOpen }),
      setSurpriseOpen: (surpriseOpen) => set({ surpriseOpen }),
      confirm: (req) =>
        new Promise<boolean>((resolve) => {
          get().confirmRequest?.resolve(false);
          set({ confirmRequest: { ...req, resolve } });
        }),
      resolveConfirm: (ok) => {
        get().confirmRequest?.resolve(ok);
        set({ confirmRequest: null });
      },
    }),
    {
      name: 'uv:ui',
      // Apenas preferências visuais (não sensíveis) ficam no localStorage.
      partialize: (s) => ({ theme: s.theme, motion: s.motion, sidebarCollapsed: s.sidebarCollapsed, discreet: s.discreet }),
    },
  ),
);

export const toast = (t: Omit<Toast, 'id'>) => useUI.getState().toast(t);
export const confirmDialog = (req: ConfirmRequest) => useUI.getState().confirm(req);
