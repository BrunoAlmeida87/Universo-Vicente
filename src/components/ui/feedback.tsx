import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useUI } from '@/stores/ui';
import { cn } from '@/lib/cn';
import { EmptyIllustration, type EmptyKind } from '@/components/illustrations/EmptyIllustrations';
import { Button, Input } from './primitives';
import { Modal } from './overlay';

export function EmptyState({
  title,
  description,
  action,
  kind = 'planet',
  className,
  compact,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  kind?: EmptyKind;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'gap-2 py-8' : 'gap-3 py-14', className)}>
      <EmptyIllustration kind={kind} className={compact ? 'h-20' : undefined} />
      <h3 className="font-display text-lg text-ink">{title}</h3>
      {description && <p className="max-w-md text-sm text-ink-soft">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Toaster() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[100] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:pr-6" aria-live="polite" role="status">
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon = t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? AlertTriangle : Info;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-lift"
            >
              <Icon
                className={cn(
                  'mt-0.5 size-5 shrink-0',
                  t.kind === 'success' ? 'text-sage-deep dark:text-sage' : t.kind === 'error' ? 'text-[#b04545]' : 'text-sky-deep dark:text-sky',
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 text-xs break-words text-ink-soft">{t.description}</p>}
                {t.action && (
                  <button
                    type="button"
                    className="mt-1.5 text-xs font-bold text-ink underline underline-offset-2"
                    onClick={() => {
                      t.action?.onClick();
                      dismiss(t.id);
                    }}
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
              <button type="button" onClick={() => dismiss(t.id)} className="rounded-full p-1 text-ink-faint hover:bg-surface-2" aria-label="Dispensar aviso">
                <X className="size-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function ConfirmHost() {
  const req = useUI((s) => s.confirmRequest);
  const resolve = useUI((s) => s.resolveConfirm);
  const [typed, setTyped] = useState('');
  const canConfirm = !req?.requireText || typed.trim() === req.requireText;
  return (
    <Modal
      open={!!req}
      onClose={() => {
        setTyped('');
        resolve(false);
      }}
      title={req?.title}
      size="sm"
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => {
              setTyped('');
              resolve(false);
            }}
          >
            {req?.cancelLabel ?? 'Cancelar'}
          </Button>
          <Button
            variant={req?.tone === 'danger' ? 'danger' : 'primary'}
            disabled={!canConfirm}
            onClick={() => {
              setTyped('');
              resolve(true);
            }}
            data-autofocus
          >
            {req?.confirmLabel ?? 'Confirmar'}
          </Button>
        </>
      }
    >
      {req?.description && <p className="text-sm leading-relaxed text-ink-soft">{req.description}</p>}
      {req?.requireText && (
        <div className="mt-4">
          <label className="text-xs font-semibold text-ink-soft" htmlFor="confirm-text">
            Digite <strong className="text-ink">{req.requireText}</strong> para confirmar
          </label>
          <Input id="confirm-text" className="mt-1.5" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </div>
      )}
    </Modal>
  );
}

interface BoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode; fallback?: (error: Error, reset: () => void) => ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };
  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro na interface:', error, info.componentStack);
  }
  reset = () => this.setState({ error: null });
  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback(this.state.error, this.reset);
      return (
        <div className="mx-auto max-w-lg py-16 text-center">
          <EmptyIllustration kind="moon" className="mx-auto" />
          <h2 className="mt-4 font-display text-2xl text-ink">Algo saiu da órbita</h2>
          <p className="mt-2 text-sm text-ink-soft">Esta tela encontrou um erro inesperado. Seus dados continuam guardados no dispositivo.</p>
          <pre className="mt-4 max-h-32 overflow-auto rounded-xl bg-surface-2 p-3 text-left text-xs text-ink-soft">{this.state.error.message}</pre>
          <div className="mt-5 flex justify-center gap-2">
            <Button onClick={this.reset}>Tentar novamente</Button>
            <Button variant="ghost" onClick={() => window.location.reload()}>
              Recarregar
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
