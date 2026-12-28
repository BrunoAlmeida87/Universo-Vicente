import { Logo } from '@/components/illustrations/Brand';
import { Button } from '@/components/ui/primitives';

export function Splash({ error }: { error?: string | null }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-bg px-6 text-center">
      <Logo className="size-16 animate-float" />
      {error ? (
        <>
          <p className="font-display text-xl text-ink">Não foi possível abrir o armazenamento local</p>
          <p className="max-w-md text-sm text-ink-soft">{error}</p>
          <p className="max-w-md text-xs text-ink-faint">Verifique se o navegador permite armazenamento (o modo anônimo de alguns navegadores bloqueia o IndexedDB).</p>
          <Button onClick={() => window.location.reload()}>Tentar novamente</Button>
        </>
      ) : (
        <p className="text-sm text-ink-faint">Abrindo o universo…</p>
      )}
    </div>
  );
}
