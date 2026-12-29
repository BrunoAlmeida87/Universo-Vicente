import { useEffect, useMemo, useState } from 'react';
import { Lock, Mail, MailOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Field, Input, Segmented, Select, Switch, Textarea } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { EmptyState } from '@/components/ui/feedback';
import { useActivePeople, useBirthDate, usePeopleMap, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { confirmDialog, toast } from '@/stores/ui';
import { formatCountdown, letterInfo, sortLetters, type LetterInfo } from '@/lib/letters';
import { capitalize, formatLongDate, formatShortDate } from '@/lib/dates';
import { formatAgeShort, safeAgeAt } from '@/lib/age';
import { newId, nowISO } from '@/lib/ids';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { Letter } from '@/domain/schema';

type DeliverMode = 'idade' | 'data' | 'nenhuma';

function deliverLabel(letter: Letter, info: LetterInfo) {
  const age = letter.deliverAtAge
    ? `aos ${letter.deliverAtAge.years} ${letter.deliverAtAge.years === 1 ? 'ano' : 'anos'}${letter.deliverAtAge.months ? ` e ${letter.deliverAtAge.months} ${letter.deliverAtAge.months === 1 ? 'mês' : 'meses'}` : ''}`
    : null;
  if (info.deliverDate) return `Para abrir ${age ? `${age} · ` : 'em '}${formatShortDate(info.deliverDate)}`;
  if (age) return `Para abrir ${age}${info.missingBirth ? ' (informe a data de nascimento para calcular o dia)' : ''}`;
  return 'Sem data de abertura';
}

function LetterForm({ open, onClose, letter }: { open: boolean; onClose: () => void; letter: Letter | null }) {
  const upsert = useData((s) => s.upsert);
  const isDemo = useData((s) => s.isDemo);
  const people = useActivePeople();
  const today = useToday();
  const birthDate = useBirthDate();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [author, setAuthor] = useState('');
  const [authorPersonId, setAuthorPerson] = useState('');
  const [writtenAt, setWrittenAt] = useState(today);
  const [mode, setMode] = useState<DeliverMode>('idade');
  const [years, setYears] = useState('18');
  const [months, setMonths] = useState('0');
  const [deliverAt, setDeliverAt] = useState('');
  const [sealed, setSealed] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(letter?.title ?? '');
    setBody(letter?.body ?? '');
    setAuthor(letter?.author ?? '');
    setAuthorPerson(letter?.authorPersonId ?? '');
    setWrittenAt(letter?.writtenAt ?? today);
    setMode(letter ? (letter.deliverAt ? 'data' : letter.deliverAtAge ? 'idade' : 'nenhuma') : 'idade');
    setYears(String(letter?.deliverAtAge?.years ?? 18));
    setMonths(String(letter?.deliverAtAge?.months ?? 0));
    setDeliverAt(letter?.deliverAt ?? '');
    setSealed(letter?.sealed ?? true);
    setError(null);
  }, [open, letter, today]);

  const save = async () => {
    setError(null);
    if (!title.trim()) return setError('Dê um título para a carta.');
    if (!body.trim()) return setError('A carta está vazia.');
    if (writtenAt > today) return setError('A data em que foi escrita não pode estar no futuro.');
    if (mode === 'data' && !deliverAt) return setError('Escolha a data de abertura.');
    const y = Number(years);
    const m = Number(months);
    if (mode === 'idade' && (!Number.isInteger(y) || y < 0 || y > 120 || !Number.isInteger(m) || m < 0 || m > 11)) return setError('Idade de abertura inválida.');
    const now = nowISO();
    const person = people.find((p) => p.id === authorPersonId);
    await upsert('letters', {
      id: letter?.id ?? newId('carta'),
      title: title.trim(),
      body: body.trim(),
      author: author.trim() || (person ? person.name : ''),
      authorPersonId: authorPersonId || null,
      writtenAt,
      deliverAt: mode === 'data' ? deliverAt : null,
      deliverAtAge: mode === 'idade' ? { years: y, months: m } : null,
      sealed,
      isDemo: letter?.isDemo ?? isDemo,
      deletedAt: null,
      createdAt: letter?.createdAt ?? now,
      updatedAt: now,
    });
    toast({ kind: 'success', title: letter ? 'Carta atualizada' : sealed ? 'Carta selada' : 'Carta guardada' });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={letter ? 'Editar carta' : 'Nova carta para o futuro'}
      description="Escreva para o Vicente ler mais tarde. A carta fica guardada neste aparelho, junto com as outras memórias."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {sealed ? 'Selar carta' : 'Guardar carta'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Título" htmlFor="lt-title">
          <Input id="lt-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Para quando você fizer 18 anos" autoFocus />
        </Field>
        <Field label="Carta" htmlFor="lt-body">
          <Textarea id="lt-body" rows={10} value={body} onChange={(e) => setBody(e.target.value)} className="font-display text-[16px] leading-relaxed" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Quem escreve" htmlFor="lt-person" optional>
            <Select id="lt-person" value={authorPersonId} onChange={(e) => setAuthorPerson(e.target.value)}>
              <option value="">—</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Assinatura" htmlFor="lt-author" optional hint="Como aparece no fim da carta.">
            <Input id="lt-author" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Ex.: Mamãe" />
          </Field>
          <Field label="Escrita em" htmlFor="lt-written">
            <Input id="lt-written" type="date" max={today} value={writtenAt} onChange={(e) => setWrittenAt(e.target.value)} />
          </Field>
        </div>
        <fieldset className="space-y-3 rounded-2xl border border-line p-4">
          <legend className="px-1 text-sm font-semibold text-ink">Quando abrir</legend>
          <Segmented<DeliverMode>
            ariaLabel="Quando abrir"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'idade', label: 'Numa idade' },
              { value: 'data', label: 'Numa data' },
              { value: 'nenhuma', label: 'Sem data' },
            ]}
          />
          {mode === 'idade' && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Anos" htmlFor="lt-y">
                <Input id="lt-y" type="number" min={0} max={120} value={years} onChange={(e) => setYears(e.target.value)} className="w-24" />
              </Field>
              <Field label="Meses" htmlFor="lt-m">
                <Input id="lt-m" type="number" min={0} max={11} value={months} onChange={(e) => setMonths(e.target.value)} className="w-24" />
              </Field>
              {!birthDate && <p className="pb-2 text-xs text-ink-faint">Sem data de nascimento, o dia exato será calculado quando ela for informada.</p>}
            </div>
          )}
          {mode === 'data' && (
            <Field label="Data de abertura" htmlFor="lt-date">
              <Input id="lt-date" type="date" value={deliverAt} onChange={(e) => setDeliverAt(e.target.value)} className="w-52" />
            </Field>
          )}
          <Switch
            checked={sealed}
            onChange={setSealed}
            label="Selar até a data"
            description="O texto fica escondido até o dia da abertura. É um combinado da família: quem tem acesso a este navegador ainda pode abrir antes."
          />
        </fieldset>
        {error && (
          <p role="alert" className="text-sm font-semibold text-terracotta-deep dark:text-terracotta">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

function LetterReader({ letter, info, onClose, onEdit }: { letter: Letter | null; info: LetterInfo | null; onClose: () => void; onEdit: (l: Letter) => void }) {
  const upsert = useData((s) => s.upsert);
  const softDelete = useData((s) => s.softDelete);
  const restore = useData((s) => s.restore);
  const birthDate = useBirthDate();
  const [peek, setPeek] = useState(false);
  useEffect(() => setPeek(false), [letter?.id]);
  if (!letter || !info) return null;
  const hidden = info.state === 'selada' && !peek;
  const writtenAge = safeAgeAt(birthDate, letter.writtenAt);

  const openEarly = async () => {
    const ok = await confirmDialog({
      title: 'Abrir antes da data?',
      description: `Esta carta foi selada para ${info.deliverDate ? formatShortDate(info.deliverDate) : 'mais tarde'}. Ela continua selada depois que você fechar.`,
      confirmLabel: 'Ler agora',
    });
    if (ok) setPeek(true);
  };
  const markOpened = async () => {
    await upsert('letters', { ...letter, sealed: false, updatedAt: nowISO() });
    toast({ kind: 'success', title: 'Carta aberta', description: 'Ela agora fica entre as cartas lidas.' });
  };
  const remove = async () => {
    const ok = await confirmDialog({
      title: `Excluir “${letter.title}”?`,
      description: 'A carta vai para a lixeira (Backup e dados) e pode ser restaurada.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!ok) return;
    await softDelete('letters', letter.id);
    onClose();
    toast({ kind: 'success', title: 'Carta excluída', action: { label: 'Desfazer', onClick: () => void restore('letters', letter.id) } });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={letter.title}
      description={`${letter.author ? `De ${letter.author} · ` : ''}escrita em ${formatShortDate(letter.writtenAt)}${writtenAge && !writtenAge.beforeBirth ? `, quando Vicente tinha ${formatAgeShort(writtenAge)}` : ''}`}
      footer={
        <>
          <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => void remove()}>
            Excluir
          </Button>
          <Button
            variant="ghost"
            icon={<Pencil className="size-4" />}
            onClick={async () => {
              if (hidden && !(await confirmDialog({ title: 'Editar uma carta selada?', description: 'O texto vai aparecer no formulário.', confirmLabel: 'Editar' }))) return;
              onEdit(letter);
            }}
          >
            Editar
          </Button>
          {info.state === 'pronta' && (
            <Button variant="primary" icon={<MailOpen className="size-4" />} onClick={() => void markOpened()}>
              Marcar como aberta
            </Button>
          )}
        </>
      }
    >
      {hidden ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-gold/20">
            <Lock className="size-7 text-gold-ink" />
          </span>
          <p className="font-display text-2xl text-ink">Carta selada</p>
          <p className="max-w-sm text-[14px] text-ink-soft">
            {deliverLabel(letter, info)}
            {info.daysUntil !== null && ` — ${formatCountdown(info.daysUntil)}`}.
          </p>
          <Button variant="ghost" size="sm" onClick={() => void openEarly()}>
            Ler antes da data
          </Button>
        </div>
      ) : (
        <article className="rounded-2xl bg-[#fbf6ea] px-6 py-7 text-[#2b3a4a] shadow-inner sm:px-10 dark:bg-[#f3ead6]">
          {info.state === 'pronta' && <p className="mb-4 text-xs font-bold tracking-[0.14em] text-[#8a6410] uppercase">Chegou o dia de abrir</p>}
          <div className="space-y-4 font-display text-[17px] leading-[1.75] whitespace-pre-line" data-sensitive="text">
            {letter.body}
          </div>
          {letter.author && <p className="mt-6 text-right font-display text-[16px] italic">— {letter.author}</p>}
        </article>
      )}
    </Modal>
  );
}

export default function LettersPage() {
  const letters = useData((s) => s.letters);
  const people = usePeopleMap();
  const birthDate = useBirthDate();
  const today = useToday();
  const [reading, setReading] = useState<string | null>(null);
  const [editing, setEditing] = useState<Letter | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const items = useMemo(
    () => sortLetters(letters.filter((l) => !l.deletedAt).map((letter) => ({ letter, info: letterInfo(letter, birthDate, today) }))),
    [letters, birthDate, today],
  );
  const current = items.find((i) => i.letter.id === reading) ?? null;
  const groups: Array<{ state: LetterInfo['state']; title: string }> = [
    { state: 'pronta', title: 'Prontas para abrir' },
    { state: 'selada', title: 'Seladas' },
    { state: 'aberta', title: 'Abertas' },
  ];

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Viagens no tempo"
        title="Cartas para o futuro"
        description="Palavras escritas agora para o Vicente ler numa idade ou data combinada."
        actions={
          <Button
            variant="primary"
            icon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Escrever carta
          </Button>
        }
      />
      <div className="space-y-6 px-4 sm:px-6 lg:px-10">
        {!items.length ? (
          <EmptyState
            kind="letter"
            title="Nenhuma carta ainda"
            description="Escreva uma carta para o Vicente abrir aos 10, 15 ou 18 anos — ou em qualquer data especial."
            action={
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setFormOpen(true)}>
                Escrever a primeira carta
              </Button>
            }
          />
        ) : (
          groups.map((g) => {
            const list = items.filter((i) => i.info.state === g.state);
            if (!list.length) return null;
            return (
              <section key={g.state} aria-labelledby={`lt-${g.state}`}>
                <h2 id={`lt-${g.state}`} className="mb-3 font-display text-2xl text-ink">
                  {g.title} <span className="text-base text-ink-faint">· {list.length}</span>
                </h2>
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map(({ letter, info }) => {
                    const author = letter.authorPersonId ? people.get(letter.authorPersonId) : null;
                    return (
                      <li key={letter.id}>
                        <button
                          type="button"
                          onClick={() => setReading(letter.id)}
                          className={cn(
                            'group relative flex h-full w-full flex-col overflow-hidden rounded-card border p-5 text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift',
                            info.state === 'aberta'
                              ? 'border-line bg-surface'
                              : 'border-honey/60 bg-[linear-gradient(160deg,var(--uv-surface),color-mix(in_oklab,var(--color-honey)_14%,var(--uv-surface)))]',
                          )}
                        >
                          <span className="mb-3 flex items-center gap-2 text-xs font-bold tracking-[0.12em] text-ink-faint uppercase">
                            {info.state === 'aberta' ? (
                              <MailOpen className="size-4" />
                            ) : info.state === 'pronta' ? (
                              <Mail className="size-4 text-gold-ink" />
                            ) : (
                              <Lock className="size-4 text-gold-ink" />
                            )}
                            {info.state === 'aberta' ? 'Aberta' : info.state === 'pronta' ? 'Pronta para abrir' : 'Selada'}
                          </span>
                          <span className="font-display text-xl leading-snug text-ink group-hover:underline">{letter.title}</span>
                          <span className="mt-1 text-[13px] text-ink-soft">{letter.author || author?.name || 'Autor não informado'}</span>
                          {info.state === 'aberta' && letter.body && (
                            <span className="mt-3 line-clamp-3 font-display text-[14.5px] leading-relaxed text-ink-soft">{letter.body}</span>
                          )}
                          <span className="mt-auto pt-4 text-[12px] text-ink-faint">
                            {deliverLabel(letter, info)}
                            {info.state === 'selada' && info.daysUntil !== null && (
                              <span className="block font-semibold text-ink-soft">{capitalize(formatCountdown(info.daysUntil))}</span>
                            )}
                            <span className="block">Escrita em {formatLongDate(letter.writtenAt)}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}
        {items.length > 0 && (
          <p className="text-xs text-ink-faint">{pluralize(items.length, 'carta guardada', 'cartas guardadas')} neste aparelho. Inclua-as nos backups para não perder.</p>
        )}
      </div>
      <LetterReader
        letter={current?.letter ?? null}
        info={current?.info ?? null}
        onClose={() => setReading(null)}
        onEdit={(l) => {
          setReading(null);
          setEditing(l);
          setFormOpen(true);
        }}
      />
      <LetterForm open={formOpen} onClose={() => setFormOpen(false)} letter={editing} />
    </div>
  );
}
