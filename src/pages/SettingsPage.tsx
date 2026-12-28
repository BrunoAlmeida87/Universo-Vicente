import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Lock,
  MonitorSmartphone,
  Moon,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Field, Input, SectionTitle, Segmented, Select, Switch } from '@/components/ui/primitives';
import { CategoryIcon, CATEGORY_ICONS } from '@/components/ui/icons';
import { useMediaSrc } from '@/components/media/Media';
import { deleteStoredMedia, storeProcessed } from '@/components/media/MediaUploader';
import { useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { confirmDialog, toast, useUI } from '@/stores/ui';
import { changeVaultPassword } from '@/services/storage/spaces';
import { passwordStrength, WrongPasswordError } from '@/services/crypto/crypto';
import { CATEGORY_PALETTE } from '@/domain/categories';
import { categorySchema, type Category, type Profile } from '@/domain/schema';
import { isValidISODate, todayISO } from '@/lib/dates';
import { slugify } from '@/lib/text';
import { cn } from '@/lib/cn';

const SECTIONS = [
  { id: 'perfil', label: 'Perfil' },
  { id: 'categorias', label: 'Categorias' },
  { id: 'aparencia', label: 'Aparência' },
  { id: 'midia', label: 'Fotos e vídeos' },
  { id: 'privacidade', label: 'Privacidade e segurança' },
  { id: 'espacos', label: 'Demonstração e cofre' },
  { id: 'sobre', label: 'Sobre' },
] as const;

function Section({ id, title, eyebrow, description, children }: { id: string; title: string; eyebrow?: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <SectionTitle eyebrow={eyebrow} title={title} description={description} />
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Perfil                                                              */
/* ------------------------------------------------------------------ */

function ProfileSection() {
  const profile = useData((s) => s.profile);
  const saveProfile = useData((s) => s.saveProfile);
  const isDemo = useSession((s) => s.space) === 'demo';
  const media = useSettings((s) => s.media);
  const [form, setForm] = useState<Profile>(profile);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => setForm(profile), [profile]);
  const { src } = useMediaSrc(form.heroBlobId ? { blobId: form.heroBlobId, url: null } : null, 'thumb');
  const dirty = JSON.stringify(form) !== JSON.stringify(profile);
  const birthError =
    form.birthDate && !isValidISODate(form.birthDate) ? 'Data inválida.' : form.birthDate && form.birthDate > todayISO() ? 'A data de nascimento está no futuro.' : null;
  const patch = (p: Partial<Profile>) => setForm((f) => ({ ...f, ...p }));

  const onPhoto = async (file: File) => {
    setUploading(true);
    try {
      const processed = await storeProcessed(file, media);
      const previous = profile.heroBlobId;
      await saveProfile({ heroBlobId: processed.ref.blobId });
      if (previous) await deleteStoredMedia({ blobId: previous } as never).catch(() => undefined);
      toast({ kind: 'success', title: 'Foto principal atualizada' });
    } catch (err) {
      toast({ kind: 'error', title: 'Não foi possível usar esta imagem', description: err instanceof Error ? err.message : String(err) });
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      {isDemo && (
        <p className="mb-5 rounded-2xl bg-honey/20 px-4 py-3 text-sm text-ink">Este é o perfil fictício da demonstração. Os dados reais devem ser cadastrados no cofre privado.</p>
      )}
      <div className="grid gap-6 lg:grid-cols-[180px_1fr]">
        <div className="flex flex-col items-center gap-3">
          <div className="relative size-36 overflow-hidden rounded-full border border-line bg-surface-2" data-sensitive="media">
            {src ? <img src={src} alt="Foto principal" className="size-full object-cover" /> : <User className="absolute inset-0 m-auto size-12 text-ink-faint" />}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onPhoto(f);
              e.target.value = '';
            }}
          />
          <Button size="sm" icon={<Camera className="size-4" />} onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? 'Processando…' : src ? 'Trocar foto' : 'Escolher foto'}
          </Button>
          {profile.heroBlobId && (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                const id = profile.heroBlobId!;
                await saveProfile({ heroBlobId: null });
                await deleteStoredMedia({ blobId: id } as never).catch(() => undefined);
              }}
            >
              Remover foto
            </Button>
          )}
          <p className="text-center text-[11px] text-ink-faint">A foto fica neste aparelho; os dados de localização (EXIF) são removidos.</p>
        </div>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (birthError || !form.displayName.trim()) return;
            void saveProfile({ ...form, displayName: form.displayName.trim() }).then(() => toast({ kind: 'success', title: 'Perfil salvo' }));
          }}
        >
          <Field label="Nome exibido" hint="Usado nos textos do aplicativo." error={!form.displayName.trim() ? 'Informe um nome.' : null}>
            <Input value={form.displayName} onChange={(e) => patch({ displayName: e.target.value })} />
          </Field>
          <Field label="Nome completo" optional hint="Fica somente no seu aparelho.">
            <Input value={form.fullName ?? ''} onChange={(e) => patch({ fullName: e.target.value || null })} data-sensitive="text" />
          </Field>
          <Field label="Data de nascimento" error={birthError} hint={!form.birthDate ? 'Enquanto não for informada, a idade não é calculada.' : undefined}>
            <Input type="date" value={form.birthDate ?? ''} max={todayISO()} onChange={(e) => patch({ birthDate: e.target.value || null })} />
          </Field>
          <Field label="Hora do nascimento" optional hint="Permite o relógio de idade com horas e minutos.">
            <Input type="time" value={form.birthTime ?? ''} onChange={(e) => patch({ birthTime: e.target.value || null })} />
          </Field>
          <Field label="Local de nascimento" optional>
            <Input value={form.birthPlace ?? ''} onChange={(e) => patch({ birthPlace: e.target.value || null })} />
          </Field>
          <Field label="Sexo (para as curvas da OMS)" optional hint="Usado apenas para escolher a tabela de referência da OMS no Crescimento.">
            <Select value={form.sex ?? ''} onChange={(e) => patch({ sex: (e.target.value || null) as Profile['sex'] })}>
              <option value="">Não informado</option>
              <option value="male">Masculino</option>
              <option value="female">Feminino</option>
            </Select>
          </Field>
          <Field label="Título do livro de memórias" optional>
            <Input value={form.bookTitle ?? ''} placeholder="A história das minhas primeiras vezes" onChange={(e) => patch({ bookTitle: e.target.value || null })} />
          </Field>
          <Field label="Frase da capa" optional>
            <Input value={form.coverQuote ?? ''} onChange={(e) => patch({ coverQuote: e.target.value || null })} />
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" disabled={!dirty} onClick={() => setForm(profile)}>
              Desfazer
            </Button>
            <Button type="submit" variant="primary" disabled={!dirty || !!birthError || !form.displayName.trim()}>
              Salvar perfil
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Categorias                                                          */
/* ------------------------------------------------------------------ */

function CategoryRow({ category, index, total, usage, onMove }: { category: Category; index: number; total: number; usage: number; onMove: (dir: -1 | 1) => void }) {
  const upsert = useData((s) => s.upsert);
  const [label, setLabel] = useState(category.label);
  const [open, setOpen] = useState(false);
  useEffect(() => setLabel(category.label), [category.label]);
  const commitLabel = () => {
    const v = label.trim();
    if (v && v !== category.label) void upsert('categories', { ...category, label: v });
    else setLabel(category.label);
  };
  return (
    <li className={cn('px-3 py-2.5 sm:px-4', category.hidden && 'opacity-60')}>
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex size-9 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: category.color, color: category.colorDeep }}
          aria-label={`Cor e ícone de ${category.label}`}
          aria-expanded={open}
        >
          <CategoryIcon name={category.icon} className="size-4" />
        </button>
        <Input
          aria-label="Nome da categoria"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={commitLabel}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
          className="h-9 min-w-0 flex-1"
        />
        <span className="hidden w-20 shrink-0 text-right text-xs text-ink-faint tabular-nums sm:block">{usage} mem.</span>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-2 hover:text-ink disabled:opacity-30"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            aria-label="Subir"
          >
            <ArrowUp className="size-4" />
          </button>
          <button
            type="button"
            className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-2 hover:text-ink disabled:opacity-30"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            aria-label="Descer"
          >
            <ArrowDown className="size-4" />
          </button>
          <button
            type="button"
            className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-2 hover:text-ink"
            onClick={() => void upsert('categories', { ...category, hidden: !category.hidden })}
            aria-label={category.hidden ? 'Mostrar categoria' : 'Ocultar categoria'}
            title={category.hidden ? 'Mostrar' : 'Ocultar'}
          >
            {category.hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
          {!category.builtIn && (
            <button
              type="button"
              className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-2 hover:text-[#9c3d3d]"
              aria-label="Excluir categoria"
              onClick={async () => {
                if (usage > 0) {
                  toast({
                    kind: 'info',
                    title: 'Categoria em uso',
                    description: `${usage} memória(s) usam “${category.label}”. Oculte a categoria ou remova-a dessas memórias antes de excluir.`,
                  });
                  return;
                }
                if (await confirmDialog({ title: `Excluir “${category.label}”?`, confirmLabel: 'Excluir', tone: 'danger' }))
                  await useData.getState().removeHard('categories', category.id);
              }}
            >
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      </div>
      {open && (
        <div className="mt-3 space-y-3 rounded-2xl bg-surface-2/60 p-3">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor">
            {CATEGORY_PALETTE.map((p) => (
              <button
                key={p.color}
                type="button"
                role="radio"
                aria-checked={p.color === category.color}
                aria-label={p.color}
                onClick={() => void upsert('categories', { ...category, color: p.color, colorDeep: p.colorDeep })}
                className={cn('size-7 rounded-full border-2', p.color === category.color ? 'border-ink' : 'border-transparent')}
                style={{ backgroundColor: p.color }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Ícone">
            {Object.keys(CATEGORY_ICONS).map((name) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={name === category.icon}
                aria-label={name}
                onClick={() => void upsert('categories', { ...category, icon: name })}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg text-ink-soft hover:bg-surface',
                  name === category.icon && 'bg-surface text-ink ring-1 ring-line-strong',
                )}
              >
                <CategoryIcon name={name} className="size-4" />
              </button>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

function CategoriesSection() {
  const categories = useData((s) => s.categories);
  const events = useData((s) => s.events);
  const upsert = useData((s) => s.upsert);
  const [newLabel, setNewLabel] = useState('');
  const sorted = useMemo(() => [...categories].sort((a, b) => a.order - b.order), [categories]);
  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of events) if (!e.deletedAt) for (const c of e.categories) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  }, [events]);
  const move = async (index: number, dir: -1 | 1) => {
    const list = [...sorted];
    const [item] = list.splice(index, 1);
    list.splice(index + dir, 0, item);
    for (const [i, c] of list.entries()) if (c.order !== i) await upsert('categories', { ...c, order: i });
  };
  const add = async () => {
    const label = newLabel.trim();
    if (!label) return;
    let id = slugify(label) || 'categoria';
    let n = 2;
    while (categories.some((c) => c.id === id)) id = `${slugify(label)}-${n++}`;
    const colors = CATEGORY_PALETTE[categories.length % CATEGORY_PALETTE.length];
    await upsert('categories', categorySchema.parse({ id, label, color: colors.color, colorDeep: colors.colorDeep, order: categories.length, builtIn: false }));
    setNewLabel('');
  };
  return (
    <Card className="overflow-hidden">
      <ul className="divide-y divide-line">
        {sorted.map((c, i) => (
          <CategoryRow key={c.id} category={c} index={i} total={sorted.length} usage={usage.get(c.id) ?? 0} onMove={(d) => void move(i, d)} />
        ))}
      </ul>
      <form
        className="flex gap-2 border-t border-line bg-surface-2/40 p-3 sm:p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Input aria-label="Nova categoria" placeholder="Nova categoria" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} className="flex-1" />
        <Button type="submit" icon={<Plus className="size-4" />} disabled={!newLabel.trim()}>
          Adicionar
        </Button>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Aparência e mídia                                                   */
/* ------------------------------------------------------------------ */

function AppearanceSection() {
  const theme = useUI((s) => s.theme);
  const setTheme = useUI((s) => s.setTheme);
  const motion = useUI((s) => s.motion);
  const setMotion = useUI((s) => s.setMotion);
  return (
    <Card className="space-y-5 p-5 sm:p-6">
      <div>
        <p className="mb-2 text-[13px] font-semibold text-ink">Tema</p>
        <Segmented
          ariaLabel="Tema"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: 'Automático', icon: <MonitorSmartphone className="size-4" /> },
            { value: 'light', label: 'Claro', icon: <Sun className="size-4" /> },
            { value: 'dark', label: 'Escuro', icon: <Moon className="size-4" /> },
          ]}
        />
      </div>
      <div>
        <p className="mb-2 text-[13px] font-semibold text-ink">Animações</p>
        <Segmented
          ariaLabel="Animações"
          value={motion}
          onChange={setMotion}
          options={[
            { value: 'system', label: 'Seguir o sistema' },
            { value: 'reduce', label: 'Reduzir movimento' },
            { value: 'full', label: 'Completas' },
          ]}
        />
        <p className="mt-2 text-xs text-ink-faint">“Reduzir movimento” desativa transições, brilho das estrelas e animações das constelações.</p>
      </div>
      <p className="text-xs text-ink-faint">Tema e animações são preferências deste navegador e não entram nos backups.</p>
    </Card>
  );
}

function MediaSection() {
  const media = useSettings((s) => s.media);
  const update = useSettings((s) => s.update);
  const set = (p: Partial<typeof media>) => void update({ media: { ...media, ...p } });
  return (
    <Card className="space-y-5 p-5 sm:p-6">
      <Switch
        checked={media.compress}
        onChange={(v) => set({ compress: v })}
        label="Comprimir fotos ao adicionar"
        description="Reduz bastante o espaço ocupado. Vídeos e áudios são guardados como foram gravados."
      />
      <div className={cn('grid gap-4 sm:grid-cols-2', !media.compress && 'pointer-events-none opacity-50')}>
        <Field label="Tamanho máximo (lado maior)">
          <Select value={String(media.maxDimension)} onChange={(e) => set({ maxDimension: Number(e.target.value) })}>
            {[1280, 1600, 2048, 2560, 3200, 4096].map((v) => (
              <option key={v} value={v}>
                {v} px{v === 2048 ? ' (recomendado)' : ''}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={`Qualidade: ${Math.round(media.quality * 100)}%`}>
          <input
            type="range"
            min={0.5}
            max={0.95}
            step={0.05}
            value={media.quality}
            onChange={(e) => set({ quality: Number(e.target.value) })}
            className="mt-2 w-full accent-[#243B53]"
          />
        </Field>
      </div>
      <p className="text-xs text-ink-faint">Ao processar fotos, os metadados (inclusive a localização GPS) são sempre removidos, mesmo sem compressão.</p>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Privacidade                                                         */
/* ------------------------------------------------------------------ */

function ChangePassword() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  const strength = passwordStrength(next);
  const ok = current && next.length >= 8 && next === confirm && next !== current;
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ok) return;
        setBusy(true);
        try {
          await changeVaultPassword(current, next, hint || null);
          useSession.setState({ deviceRemembered: false });
          setCurrent('');
          setNext('');
          setConfirm('');
          setHint('');
          toast({ kind: 'success', title: 'Senha alterada', description: 'Use a nova senha no próximo desbloqueio. Backups criptografados antigos continuam com a senha antiga.' });
        } catch (err) {
          toast({
            kind: 'error',
            title: err instanceof WrongPasswordError ? 'Senha atual incorreta' : 'Não foi possível alterar a senha',
            description: err instanceof WrongPasswordError ? undefined : err instanceof Error ? err.message : String(err),
          });
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="Senha atual" className="sm:col-span-2">
        <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="Nova senha" hint={next ? strength.label : 'Mínimo de 8 caracteres. Prefira uma frase longa.'}>
        <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label="Confirme a nova senha" error={confirm && next !== confirm ? 'As senhas não coincidem.' : null}>
        <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Field label="Dica da senha" optional hint="Visível na tela de desbloqueio. Nunca escreva a própria senha." className="sm:col-span-2">
        <Input value={hint} onChange={(e) => setHint(e.target.value)} />
      </Field>
      <div className="flex justify-end sm:col-span-2">
        <Button type="submit" variant="primary" icon={<KeyRound className="size-4" />} disabled={!ok || busy}>
          {busy ? 'Alterando…' : 'Alterar senha'}
        </Button>
      </div>
    </form>
  );
}

function PrivacySection() {
  const space = useSession((s) => s.space);
  const encrypted = useSession((s) => s.encrypted);
  const remembered = useSession((s) => s.deviceRemembered);
  const lock = useSession((s) => s.lock);
  const forgetDevice = useSession((s) => s.forgetDevice);
  const autoLock = useSettings((s) => s.autoLockMinutes);
  const mapConsent = useSettings((s) => s.mapTilesConsent);
  const update = useSettings((s) => s.update);
  const discreet = useUI((s) => s.discreet);
  const setDiscreet = useUI((s) => s.setDiscreet);
  const isPrivate = space === 'private';
  return (
    <div className="space-y-4">
      <Card className={cn('flex gap-3 p-5', isPrivate ? 'border-sage/70 bg-sage/10' : 'border-honey/70 bg-honey/10')}>
        {isPrivate ? <ShieldCheck className="mt-0.5 size-5 shrink-0 text-sage-deep" /> : <FlaskConical className="mt-0.5 size-5 shrink-0 text-honey-deep" />}
        <div className="text-sm text-ink">
          <p className="font-semibold">{isPrivate ? 'Você está no cofre privado' : 'Você está na demonstração'}</p>
          <p className="mt-1 text-ink-soft">
            {isPrivate
              ? `Os registros, as preferências e as mídias deste espaço são guardados ${encrypted ? 'criptografados (AES-256-GCM) com uma chave derivada da sua senha' : 'neste aparelho'}. Sem a senha, não há como recuperar os dados — mantenha backups.`
              : 'A demonstração usa apenas dados fictícios e não é criptografada. Não guarde memórias reais aqui.'}
          </p>
        </div>
      </Card>

      <Card className="space-y-5 p-5 sm:p-6">
        <Switch
          checked={discreet}
          onChange={setDiscreet}
          label="Modo discreto"
          description="Desfoca fotos, nome completo, data de nascimento e locais até você passar o mouse ou tocar. Útil ao mostrar o aplicativo em público."
        />
        <Switch
          checked={mapConsent}
          onChange={(v) => void update({ mapTilesConsent: v })}
          label="Mapa com ruas (OpenStreetMap)"
          description="Desligado: o mapa usa apenas um contorno offline, sem nenhuma conexão. Ligado: o navegador baixa imagens de mapa de tile.openstreetmap.org, que recebe as regiões visualizadas (nunca os seus dados)."
        />
        {isPrivate && (
          <Field
            label="Bloqueio automático"
            hint={
              remembered ? 'Desativado enquanto “lembrar este aparelho” estiver ativo.' : 'Bloqueia o cofre após um período sem uso. O aplicativo também bloqueia ao ser fechado.'
            }
          >
            <Select value={String(autoLock)} onChange={(e) => void update({ autoLockMinutes: Number(e.target.value) })} disabled={remembered}>
              {[1, 5, 10, 15, 30, 60].map((m) => (
                <option key={m} value={m}>
                  Após {m} {m === 1 ? 'minuto' : 'minutos'} sem uso
                </option>
              ))}
              <option value={0}>Somente ao fechar o aplicativo</option>
            </Select>
          </Field>
        )}
        {isPrivate && (
          <div className="flex flex-wrap gap-2">
            <Button icon={<Lock className="size-4" />} onClick={lock}>
              Bloquear agora
            </Button>
            {remembered && (
              <Button
                variant="ghost"
                onClick={async () => {
                  await forgetDevice();
                  toast({ kind: 'success', title: 'Este aparelho foi esquecido', description: 'A senha será pedida no próximo acesso.' });
                }}
              >
                Esquecer este aparelho
              </Button>
            )}
          </div>
        )}
      </Card>

      {isPrivate && encrypted && (
        <Card className="p-5 sm:p-6">
          <h3 className="mb-1 font-display text-lg text-ink">Trocar a senha do cofre</h3>
          <p className="mb-4 text-sm text-ink-soft">Os dados não são recriptografados: a chave de dados é apenas protegida pela nova senha.</p>
          <ChangePassword />
        </Card>
      )}

      <Card className="p-5 text-sm text-ink-soft sm:p-6">
        <h3 className="mb-2 font-display text-lg text-ink">O que este aplicativo não faz</h3>
        <ul className="list-disc space-y-1 pl-5">
          <li>Não envia memórias, fotos ou dados a nenhum servidor.</li>
          <li>Não usa rastreadores, analytics nem cookies de terceiros.</li>
          <li>Não sincroniza entre aparelhos: cada aparelho tem seus próprios dados. Use backups para transferir.</li>
          <li>Não faz avaliações, notas ou diagnósticos sobre o desenvolvimento.</li>
        </ul>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Espaços                                                             */
/* ------------------------------------------------------------------ */

function SpacesSection() {
  const space = useSession((s) => s.space);
  const vaultExists = useSession((s) => s.vaultExists);
  const enterDemo = useSession((s) => s.enterDemo);
  const goToPrivate = useSession((s) => s.goToPrivate);
  const deleteDemo = useSession((s) => s.deleteDemo);
  const deletePrivate = useSession((s) => s.deletePrivate);
  const isDemo = space === 'demo';
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="flex flex-col p-5 sm:p-6">
        <h3 className="flex items-center gap-2 font-display text-lg text-ink">
          <FlaskConical className="size-5 text-honey-deep" /> Demonstração
        </h3>
        <p className="mt-1 flex-1 text-sm text-ink-soft">Mais de 80 memórias fictícias para conhecer o aplicativo. Ficam num banco separado e nunca se misturam com o cofre.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {isDemo ? (
            <Button
              icon={<RefreshCw className="size-4" />}
              onClick={async () => {
                if (
                  await confirmDialog({
                    title: 'Recarregar a demonstração?',
                    description: 'As alterações feitas na demonstração serão descartadas e os dados fictícios originais, recriados.',
                    confirmLabel: 'Recarregar',
                  })
                )
                  await enterDemo(true);
              }}
            >
              Recarregar dados fictícios
            </Button>
          ) : (
            <Button onClick={() => void enterDemo(false)}>Abrir demonstração</Button>
          )}
          <Button
            variant="ghost"
            icon={<Trash2 className="size-4" />}
            onClick={async () => {
              if (
                await confirmDialog({
                  title: 'Remover a demonstração?',
                  description: 'Todos os dados fictícios serão apagados deste aparelho. O cofre privado não é afetado.',
                  confirmLabel: 'Remover',
                  tone: 'danger',
                })
              ) {
                await deleteDemo();
                toast({ kind: 'success', title: 'Demonstração removida' });
              }
            }}
          >
            Remover demonstração
          </Button>
        </div>
      </Card>
      <Card className="flex flex-col p-5 sm:p-6">
        <h3 className="flex items-center gap-2 font-display text-lg text-ink">
          <ShieldCheck className="size-5 text-sage-deep" /> Cofre privado
        </h3>
        <p className="mt-1 flex-1 text-sm text-ink-soft">
          {vaultExists ? 'Seu espaço criptografado com as memórias reais.' : 'Ainda não existe um cofre neste aparelho. Crie um para começar a guardar memórias reais.'}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {isDemo && (
            <Button variant="primary" onClick={() => void goToPrivate()}>
              {vaultExists ? 'Ir para o cofre' : 'Criar meu cofre'}
            </Button>
          )}
          {vaultExists && (
            <Button
              variant="danger"
              icon={<ShieldAlert className="size-4" />}
              onClick={async () => {
                const ok = await confirmDialog({
                  title: 'Apagar o cofre privado?',
                  description:
                    'Todas as memórias reais, fotos, vídeos e configurações do cofre serão apagadas deste aparelho de forma irreversível. Só será possível recuperá-las com um backup.',
                  confirmLabel: 'Apagar para sempre',
                  tone: 'danger',
                  requireText: 'APAGAR',
                });
                if (ok) await deletePrivate();
              }}
            >
              Apagar cofre
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

function AboutSection() {
  return (
    <Card className="space-y-2 p-5 text-sm text-ink-soft sm:p-6">
      <p>
        <strong className="text-ink">Universo Vicente</strong> · versão {__APP_VERSION__}
      </p>
      <p>Aplicativo estático, instalável e que funciona offline. O código é público; as memórias reais ficam apenas nos aparelhos da família.</p>
      <p>
        Curvas de crescimento: padrões de crescimento infantil da Organização Mundial da Saúde (WHO Child Growth Standards, 2006), a partir das tabelas oficiais publicadas pela
        OMS. Mapa offline: Natural Earth via world-atlas. Ruas (opcional): © colaboradores do OpenStreetMap.
      </p>
      <p>
        <Link to="/dados" className="font-semibold text-ink underline underline-offset-4">
          Backup e dados
        </Link>{' '}
        · guias de importação, backup e privacidade estão na pasta <code className="rounded bg-surface-2 px-1">docs/</code> do repositório.
      </p>
    </Card>
  );
}

export default function SettingsPage() {
  return (
    <div className="pb-10">
      <PageHeader eyebrow="Cuidar" title="Configurações" description="Perfil, categorias, aparência, privacidade e espaços de dados." />
      <div className="px-4 sm:px-6 lg:px-10">
        <nav
          aria-label="Seções"
          className="sticky top-16 z-20 -mx-4 mb-6 flex gap-1.5 overflow-x-auto border-b border-line bg-canvas/90 px-4 py-2 backdrop-blur scrollbar-none sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
        >
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold text-ink-soft hover:bg-surface-2 hover:text-ink"
            >
              {s.label}
            </a>
          ))}
        </nav>
        <div className="space-y-12">
          <Section id="perfil" eyebrow="Quem é" title="Perfil">
            <ProfileSection />
          </Section>
          <Section
            id="categorias"
            eyebrow="Organização"
            title="Categorias"
            description="Renomeie, reordene, mude cor e ícone, oculte ou crie categorias. A ordem vale para filtros, faixas e gráficos."
          >
            <CategoriesSection />
          </Section>
          <Section id="aparencia" eyebrow="Visual" title="Aparência">
            <AppearanceSection />
          </Section>
          <Section id="midia" eyebrow="Arquivos" title="Fotos e vídeos">
            <MediaSection />
          </Section>
          <Section id="privacidade" eyebrow="Proteção" title="Privacidade e segurança">
            <PrivacySection />
          </Section>
          <Section id="espacos" eyebrow="Dados" title="Demonstração e cofre">
            <SpacesSection />
          </Section>
          <Section id="sobre" eyebrow="Informações" title="Sobre">
            <AboutSection />
          </Section>
        </div>
      </div>
    </div>
  );
}
