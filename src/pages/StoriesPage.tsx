import { useEffect, useMemo, useState } from 'react';
import { Dices, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Chip, Field, Input, Segmented, Select, Textarea } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { EmptyState } from '@/components/ui/feedback';
import { Avatar } from '@/components/media/Media';
import { PeoplePicker } from '@/components/events/EventFormParts';
import { useActivePeople, useBirthDate, usePeopleMap, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { confirmDialog, toast, useUI } from '@/stores/ui';
import { STORY_KIND_LABELS } from '@/domain/labels';
import { STORY_KINDS, type Story, type StoryKind } from '@/domain/schema';
import { formatAgeShort, safeAgeAt } from '@/lib/age';
import { formatShortDate } from '@/lib/dates';
import { newId, nowISO } from '@/lib/ids';
import { normalizeText, pluralize, quoted } from '@/lib/text';
import { pickRandom } from '@/lib/random';
import { cn } from '@/lib/cn';

type Sort = 'recentes' | 'antigas';

const KIND_TONE: Record<StoryKind, string> = {
  frase: 'bg-gold/15 border-honey/50',
  historia: 'bg-lilac/15 border-lilac/50',
  curiosidade: 'bg-sky/15 border-sky/50',
};

function StoryForm({ open, onClose, story }: { open: boolean; onClose: () => void; story: Story | null }) {
  const upsert = useData((s) => s.upsert);
  const isDemo = useData((s) => s.isDemo);
  const people = useActivePeople();
  const today = useToday();
  const [kind, setKind] = useState<StoryKind>('frase');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [context, setContext] = useState('');
  const [date, setDate] = useState('');
  const [who, setWho] = useState<string[]>([]);
  const [tags, setTags] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setKind(story?.kind ?? 'frase');
    setTitle(story?.title ?? '');
    setText(story?.text ?? '');
    setContext(story?.context ?? '');
    setDate(story?.date ?? today);
    setWho(story?.people ?? []);
    setTags(story?.tags.join(', ') ?? '');
    setError(null);
  }, [open, story, today]);

  const save = async () => {
    setError(null);
    if (!text.trim()) return setError('Escreva a frase ou a história.');
    if (date && date > today) return setError('A data não pode estar no futuro.');
    const now = nowISO();
    await upsert('stories', {
      id: story?.id ?? newId('hist'),
      kind,
      title: title.trim(),
      text: text.trim(),
      context: context.trim(),
      date: date || null,
      people: who,
      tags: [
        ...new Set(
          tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        ),
      ],
      eventId: story?.eventId ?? null,
      isDemo: story?.isDemo ?? isDemo,
      deletedAt: null,
      createdAt: story?.createdAt ?? now,
      updatedAt: now,
    });
    toast({ kind: 'success', title: story ? 'Registro atualizado' : 'Guardado' });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={story ? 'Editar' : 'Nova frase ou história'}
      description="Frases engraçadas, pequenas histórias e curiosidades — do jeito que aconteceram."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented<StoryKind> ariaLabel="Tipo" value={kind} onChange={setKind} options={STORY_KINDS.map((k) => ({ value: k, label: STORY_KIND_LABELS[k] }))} />
        <Field label={kind === 'frase' ? 'A frase, como foi dita' : 'O texto'} htmlFor="st-text">
          <Textarea id="st-text" rows={kind === 'frase' ? 2 : 6} value={text} onChange={(e) => setText(e.target.value)} className="font-display text-[16px]" autoFocus />
        </Field>
        <Field label="Contexto" htmlFor="st-ctx" optional hint="O que estava acontecendo, para quem foi dito, o que significava.">
          <Textarea id="st-ctx" rows={2} value={context} onChange={(e) => setContext(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Título" htmlFor="st-title" optional>
            <Input id="st-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Data" htmlFor="st-date" optional hint="Deixe em branco se não lembrar.">
            <Input id="st-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <PeoplePicker people={people} value={who} onChange={setWho} label="Quem estava junto" />
        <Field label="Etiquetas" htmlFor="st-tags" optional hint="Separe por vírgula.">
          <Input id="st-tags" value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="text-sm font-semibold text-terracotta-deep dark:text-terracotta">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

function StoryCard({ story, onEdit, highlight }: { story: Story; onEdit: (s: Story) => void; highlight?: boolean }) {
  const people = usePeopleMap();
  const birthDate = useBirthDate();
  const softDelete = useData((s) => s.softDelete);
  const restore = useData((s) => s.restore);
  const openEvent = useUI((s) => s.openEvent);
  const age = safeAgeAt(birthDate, story.date);
  const remove = async () => {
    const ok = await confirmDialog({
      title: 'Excluir este registro?',
      description: 'Ele vai para a lixeira (Backup e dados) e pode ser restaurado.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!ok) return;
    await softDelete('stories', story.id);
    toast({ kind: 'success', title: 'Excluído', action: { label: 'Desfazer', onClick: () => void restore('stories', story.id) } });
  };
  return (
    <article
      id={`story-${story.id}`}
      className={cn(
        'group mb-4 break-inside-avoid rounded-card border p-5 shadow-soft transition',
        KIND_TONE[story.kind],
        highlight && 'ring-2 ring-ink ring-offset-2 ring-offset-bg',
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold tracking-[0.14em] text-ink-faint uppercase">{STORY_KIND_LABELS[story.kind]}</span>
        <span className="flex gap-1 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <button type="button" onClick={() => onEdit(story)} className="rounded-full p-1.5 text-ink-faint hover:bg-surface hover:text-ink" aria-label="Editar">
            <Pencil className="size-3.5" />
          </button>
          <button type="button" onClick={() => void remove()} className="rounded-full p-1.5 text-ink-faint hover:bg-surface hover:text-ink" aria-label="Excluir">
            <Trash2 className="size-3.5" />
          </button>
        </span>
      </div>
      {story.title && <h3 className="mb-1 font-display text-lg text-ink">{story.title}</h3>}
      {story.kind === 'frase' ? (
        <p className="font-display text-[20px] leading-snug text-ink">{quoted(story.text)}</p>
      ) : (
        <p className="font-display text-[16px] leading-relaxed whitespace-pre-line text-ink">{story.text}</p>
      )}
      {story.context && <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{story.context}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-ink-faint">
        <span>
          {story.date ? formatShortDate(story.date) : 'Sem data'}
          {age && !age.beforeBirth ? ` · ${formatAgeShort(age)}` : ''}
        </span>
        {story.people.length > 0 && (
          <span className="flex items-center -space-x-1.5">
            {story.people.map((id) => (people.get(id) ? <Avatar key={id} person={people.get(id)!} size={20} /> : null))}
            <span className="pl-3">{story.people.map((id) => people.get(id)?.nickname ?? people.get(id)?.name ?? '').join(', ')}</span>
          </span>
        )}
        {story.eventId && (
          <button type="button" onClick={() => openEvent(story.eventId!)} className="underline underline-offset-2 hover:text-ink">
            Ver memória
          </button>
        )}
      </div>
      {story.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {story.tags.map((t) => (
            <span key={t} className="rounded-full bg-surface/70 px-2 py-0.5 text-[11px] text-ink-soft">
              #{t}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

export default function StoriesPage() {
  const stories = useData((s) => s.stories);
  const [kinds, setKinds] = useState<StoryKind[]>([]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recentes');
  const [editing, setEditing] = useState<Story | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const active = useMemo(() => stories.filter((s) => !s.deletedAt), [stories]);
  const list = useMemo(() => {
    const q = normalizeText(query);
    return active
      .filter((s) => (!kinds.length || kinds.includes(s.kind)) && (!q || normalizeText(`${s.title} ${s.text} ${s.context} ${s.tags.join(' ')}`).includes(q)))
      .sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return sort === 'recentes' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
      });
  }, [active, kinds, query, sort]);
  const surprise = () => {
    const pick = pickRandom(list.length ? list : active);
    if (!pick) return;
    setHighlight(pick.id);
    requestAnimationFrame(() => document.getElementById(`story-${pick.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Viagens no tempo"
        title="Frases e histórias"
        description="O jeito único de falar, as pequenas histórias e as curiosidades que não cabem numa foto."
        actions={
          <div className="flex gap-2">
            <Button icon={<Dices className="size-4" />} onClick={surprise} disabled={!active.length}>
              Sortear
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="size-4" />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Nova
            </Button>
          </div>
        }
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        {active.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar nas frases e histórias" className="pl-9" aria-label="Buscar" />
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipo">
              {STORY_KINDS.map((k) => (
                <Chip
                  key={k}
                  active={kinds.includes(k)}
                  count={active.filter((s) => s.kind === k).length}
                  onClick={() => setKinds((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]))}
                >
                  {STORY_KIND_LABELS[k]}
                </Chip>
              ))}
            </div>
            <div className="ml-auto">
              <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordem">
                <option value="recentes">Mais recentes</option>
                <option value="antigas">Mais antigas</option>
              </Select>
            </div>
          </div>
        )}
        {!active.length ? (
          <EmptyState
            kind="book"
            title="Nada guardado ainda"
            description="Guarde aqui aquela frase que fez todo mundo rir, ou a história que vocês vão querer contar daqui a anos."
            action={
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setFormOpen(true)}>
                Guardar a primeira
              </Button>
            }
          />
        ) : !list.length ? (
          <EmptyState kind="telescope" title="Nada encontrado" description="Tente outra busca ou outro tipo." />
        ) : (
          <>
            <p className="text-[13px] text-ink-faint">{pluralize(list.length, 'registro', 'registros')}</p>
            <div className="columns-1 gap-4 md:columns-2 xl:columns-3">
              {list.map((s) => (
                <StoryCard
                  key={s.id}
                  story={s}
                  highlight={highlight === s.id}
                  onEdit={(st) => {
                    setEditing(st);
                    setFormOpen(true);
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>
      <StoryForm open={formOpen} onClose={() => setFormOpen(false)} story={editing} />
    </div>
  );
}
