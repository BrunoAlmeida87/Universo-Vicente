import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, FlaskConical, KeyRound, Lock, ShieldCheck, WifiOff, EyeOff, HardDrive, AlertTriangle } from 'lucide-react';
import { Logo, StarField, Sparkle } from '@/components/illustrations/Brand';
import { Button, Card, Field, Input, Switch } from '@/components/ui/primitives';
import { useSession } from '@/stores/session';
import { passwordStrength } from '@/services/crypto/crypto';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/ui';

function PasswordMeter({ password }: { password: string }) {
  const { score, label } = passwordStrength(password);
  if (!password) return null;
  return (
    <div className="mt-1.5 flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < score ? (score <= 1 ? 'bg-terracotta' : score === 2 ? 'bg-honey' : 'bg-sage-deep') : 'bg-surface-3')} />
        ))}
      </div>
      <span className="text-[11px] font-semibold text-ink-faint">{label}</span>
    </div>
  );
}

function CreateVaultForm({ onCancel }: { onCancel: () => void }) {
  const createPrivate = useSession((s) => s.createPrivate);
  const [displayName, setDisplayName] = useState('Vicente');
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [hint, setHint] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const mismatch = confirm.length > 0 && confirm !== password;
  const valid = displayName.trim() && password.length >= 8 && password === confirm && understood;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      await createPrivate(password, hint || null, { displayName: displayName.trim(), fullName: fullName.trim() || null, birthDate: birthDate || null });
      toast({ kind: 'success', title: 'Cofre criado', description: 'Seus dados ficam apenas neste dispositivo, criptografados.' });
    } catch (err) {
      toast({ kind: 'error', title: 'Não foi possível criar o cofre', description: err instanceof Error ? err.message : String(err) });
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Como chamamos a criança?" htmlFor="cv-name">
          <Input id="cv-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required autoComplete="off" />
        </Field>
        <Field label="Data de nascimento" htmlFor="cv-birth" optional hint="Pode ser informada depois.">
          <Input id="cv-birth" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Nome completo" htmlFor="cv-full" optional>
        <Input id="cv-full" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="off" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Senha do cofre" htmlFor="cv-pass" hint="Mínimo de 8 caracteres. Prefira uma frase longa.">
          <Input id="cv-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
          <PasswordMeter password={password} />
        </Field>
        <Field label="Confirme a senha" htmlFor="cv-confirm" error={mismatch ? 'As senhas não coincidem.' : null}>
          <Input id="cv-confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </Field>
      </div>
      <Field label="Dica da senha" htmlFor="cv-hint" optional hint="Fica visível na tela de desbloqueio. Não escreva a senha aqui.">
        <Input id="cv-hint" value={hint} onChange={(e) => setHint(e.target.value)} autoComplete="off" />
      </Field>
      <div className="rounded-2xl border border-terracotta/40 bg-terracotta/10 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-ink">
          <AlertTriangle className="size-4 text-terracotta-deep" /> Importante sobre a senha
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
          A senha nunca sai deste dispositivo e não existe “recuperação”. Se ela for esquecida, os dados do cofre não poderão ser abertos. Faça backups regulares em{' '}
          <strong>Backup e dados</strong>. Os dados também não são sincronizados entre aparelhos automaticamente.
        </p>
        <div className="mt-3">
          <Switch checked={understood} onChange={setUnderstood} label="Entendi e vou guardar a senha e fazer backups" />
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Voltar
        </Button>
        <Button type="submit" variant="primary" icon={<Lock className="size-4" />} loading={busy} disabled={!valid}>
          Criar cofre criptografado
        </Button>
      </div>
    </form>
  );
}

export function WelcomePage() {
  const enterDemo = useSession((s) => s.enterDemo);
  const vault = useSession((s) => s.vaultExists);
  const goToPrivate = useSession((s) => s.goToPrivate);
  const [creating, setCreating] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  return (
    <div className="relative min-h-dvh overflow-hidden bg-bg paper-grain">
      <div className="absolute inset-x-0 top-0 h-[560px] overflow-hidden night-sky text-cream/70 sm:h-[600px]">
        <StarField count={70} />
        <svg className="absolute -bottom-px left-0 w-full text-bg" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden>
          <path d="M0 80 C 360 10, 1080 140, 1440 50 L1440 120 L0 120 Z" fill="currentColor" />
        </svg>
      </div>
      <main className="relative mx-auto flex max-w-5xl flex-col items-center px-5 pt-14 pb-16 sm:pt-20">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="flex flex-col items-center text-center text-cream">
          <Logo className="size-20 drop-shadow-xl" />
          <p className="mt-6 text-[12px] font-bold tracking-[0.24em] text-honey uppercase">Universo Vicente</p>
          <h1 className="mt-3 max-w-2xl font-display text-[34px] leading-[1.08] text-balance sm:text-5xl">A história das minhas primeiras vezes</h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-cream/80">
            Um álbum vivo, privado e offline para guardar marcos, palavras, medidas, fotografias e memórias de família — para hoje e para daqui a vinte anos.
          </p>
        </motion.div>

        {!creating ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.6 }} className="mt-14 grid w-full gap-4 md:grid-cols-2">
            <Card className="flex flex-col p-6">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-sage/40 text-sage-deep">
                <Lock className="size-5" />
              </span>
              <h2 className="mt-4 font-display text-2xl text-ink">{vault ? 'Abrir meu cofre' : 'Criar meu universo'}</h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-soft">
                {vault
                  ? 'Há um cofre criptografado neste dispositivo. Desbloqueie com a sua senha.'
                  : 'Comece o registro real com um cofre local criptografado por senha. Nada é enviado para a internet.'}
              </p>
              <Button
                variant="primary"
                size="lg"
                className="mt-5 self-start"
                iconRight={<ArrowRight className="size-4" />}
                onClick={() => (vault ? void goToPrivate() : setCreating(true))}
              >
                {vault ? 'Desbloquear' : 'Criar cofre privado'}
              </Button>
            </Card>
            <Card className="flex flex-col p-6">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-honey/45 text-honey-deep">
                <FlaskConical className="size-5" />
              </span>
              <h2 className="mt-4 font-display text-2xl text-ink">Explorar a demonstração</h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-soft">
                Conheça todas as visualizações com um perfil inteiramente fictício: mais de 90 memórias, palavras, medidas e ilustrações geradas por código.
              </p>
              <Button
                variant="secondary"
                size="lg"
                className="mt-5 self-start"
                loading={loadingDemo}
                iconRight={<ArrowRight className="size-4" />}
                onClick={async () => {
                  setLoadingDemo(true);
                  try {
                    await enterDemo();
                  } catch (err) {
                    toast({ kind: 'error', title: 'Falha ao abrir a demonstração', description: String(err) });
                    setLoadingDemo(false);
                  }
                }}
              >
                Abrir demonstração
              </Button>
            </Card>
          </motion.div>
        ) : (
          <Card className="mt-12 w-full max-w-2xl p-6 sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-sage/40 text-sage-deep">
                <KeyRound className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-2xl text-ink">Criar cofre privado</h2>
                <p className="text-sm text-ink-soft">Criptografia AES-GCM 256 com chave derivada da sua senha (PBKDF2).</p>
              </div>
            </div>
            <CreateVaultForm onCancel={() => setCreating(false)} />
          </Card>
        )}

        <ul className="mt-12 grid w-full gap-3 text-sm text-ink-soft sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: HardDrive, text: 'Dados guardados somente neste dispositivo' },
            { icon: ShieldCheck, text: 'Cofre criptografado com a Web Crypto API' },
            { icon: WifiOff, text: 'Funciona offline e pode ser instalado' },
            { icon: EyeOff, text: 'Sem rastreadores, anúncios ou analytics' },
          ].map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-2.5 rounded-2xl border border-line bg-surface/70 p-3.5">
              <Icon className="mt-0.5 size-4 shrink-0 text-ink-faint" /> {text}
            </li>
          ))}
        </ul>
        <p className="mt-8 flex items-center gap-2 text-xs text-ink-faint">
          <Sparkle size={10} className="text-gold" /> O site público contém apenas o aplicativo e dados fictícios.
        </p>
      </main>
    </div>
  );
}
