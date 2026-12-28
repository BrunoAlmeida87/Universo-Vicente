import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { FlaskConical, KeyRound, LockOpen } from 'lucide-react';
import { Logo, StarField } from '@/components/illustrations/Brand';
import { Button, Input, Switch } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { useSession } from '@/stores/session';
import { vaultHint } from '@/services/storage/spaces';
import { confirmDialog } from '@/stores/ui';

export function LockScreen() {
  const unlock = useSession((s) => s.unlock);
  const enterDemo = useSession((s) => s.enterDemo);
  const deletePrivate = useSession((s) => s.deletePrivate);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  useEffect(() => {
    void vaultHint().then(setHint);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await unlock(password, remember);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível desbloquear.');
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden night-sky px-5 py-10 text-cream">
      <StarField count={80} className="text-cream/70" />
      <motion.form
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={(e) => void submit(e)}
        className="relative w-full max-w-sm rounded-[30px] border border-white/10 bg-white/[0.06] p-7 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex flex-col items-center text-center">
          <Logo className="size-16" />
          <h1 className="mt-4 font-display text-2xl">Cofre bloqueado</h1>
          <p className="mt-1.5 text-sm text-cream/70">Digite a senha para abrir o Universo neste dispositivo.</p>
        </div>
        <label htmlFor="lock-pass" className="mt-6 block text-xs font-semibold text-cream/80">
          Senha
        </label>
        <Input
          id="lock-pass"
          type="password"
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1.5 border-white/15 bg-white/10 text-cream placeholder:text-cream/50 focus:border-honey"
          aria-invalid={!!error}
          aria-describedby={error ? 'lock-error' : undefined}
        />
        {error && (
          <p id="lock-error" role="alert" className="mt-2 text-sm font-semibold text-[#f5b3a3]">
            {error}
          </p>
        )}
        {hint && <p className="mt-2 text-xs text-cream/60">Dica: {hint}</p>}
        <div className="mt-4 rounded-2xl bg-black/15 p-3 [&_span]:!text-cream [&_.text-ink-faint]:!text-cream/60">
          <Switch
            checked={remember}
            onChange={setRemember}
            label="Manter desbloqueado neste aparelho"
            description="Guarda uma chave não exportável neste navegador. Use apenas em um aparelho só seu, protegido por bloqueio de tela."
          />
        </div>
        <Button type="submit" variant="gold" size="lg" className="mt-5 w-full" icon={<LockOpen className="size-4" />} loading={busy} disabled={!password}>
          {busy ? 'Derivando chave…' : 'Desbloquear'}
        </Button>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button type="button" className="font-semibold text-cream/75 underline-offset-2 hover:underline" onClick={() => setForgotOpen(true)}>
            Esqueci a senha
          </button>
          <button type="button" className="inline-flex items-center gap-1.5 font-semibold text-cream/75 underline-offset-2 hover:underline" onClick={() => void enterDemo()}>
            <FlaskConical className="size-3.5" /> Ver demonstração
          </button>
        </div>
      </motion.form>
      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Esqueceu a senha?" size="sm">
        <div className="space-y-3 text-sm leading-relaxed text-ink-soft">
          <p>
            Por segurança, a senha não pode ser recuperada: ela é a única forma de abrir a chave que protege os dados. Nem o aplicativo, nem o GitHub, nem ninguém consegue
            desbloquear o cofre sem ela.
          </p>
          <p>Se você tem um backup (arquivo .zip ou .uvbackup), pode apagar este cofre, criar um novo com outra senha e restaurar o backup em Backup e dados.</p>
          <Button
            variant="danger"
            icon={<KeyRound className="size-4" />}
            onClick={async () => {
              const ok = await confirmDialog({
                title: 'Apagar o cofre deste dispositivo?',
                description: 'Todas as memórias, mídias e configurações do cofre serão apagadas deste navegador. Esta ação não pode ser desfeita.',
                confirmLabel: 'Apagar definitivamente',
                tone: 'danger',
                requireText: 'APAGAR',
              });
              if (ok) {
                setForgotOpen(false);
                await deletePrivate();
              }
            }}
          >
            Apagar cofre e começar de novo
          </Button>
        </div>
      </Modal>
    </div>
  );
}
