import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/primitives';

/** Registra o service worker e avisa quando uma nova versão está pronta. */
export function UpdatePrompt() {
  const [update, setUpdate] = useState<null | ((reload?: boolean) => Promise<void>)>(null);
  const [offlineReady, setOfflineReady] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return;
        const updateSW = registerSW({
          onNeedRefresh: () => setUpdate(() => updateSW),
          onOfflineReady: () => {
            setOfflineReady(true);
            window.setTimeout(() => setOfflineReady(false), 5000);
          },
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  if (!update && !offlineReady) return null;
  return (
    <div className="fixed inset-x-0 bottom-24 z-[105] flex justify-center px-4 lg:bottom-6 lg:justify-start lg:pl-6" role="status">
      <div className="flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-lift">
        <RefreshCw className="size-4 shrink-0 text-ink-faint" />
        <p className="text-sm text-ink">{update ? 'Nova versão do aplicativo disponível.' : 'Pronto para funcionar offline.'}</p>
        {update && (
          <Button size="sm" variant="primary" onClick={() => void update(true)}>
            Atualizar
          </Button>
        )}
        <button
          type="button"
          aria-label="Dispensar"
          className="rounded-full p-1 text-ink-faint hover:bg-surface-2"
          onClick={() => {
            setUpdate(null);
            setOfflineReady(false);
          }}
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
