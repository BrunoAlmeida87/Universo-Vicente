import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Sparkles, Wand2, PenLine, Info } from 'lucide-react';
import { Modal } from '@/components/ui/overlay';
import { Button, Chip, Field, Input, Select, StarRating, Switch, Textarea } from '@/components/ui/primitives';
import { useUI, toast } from '@/stores/ui';
import { useData } from '@/stores/data';
import { useActivePeople, useCategories, useToday } from '@/hooks/useAppData';
import { parseQuickEntry, type QuickDraft } from '@/lib/quickAdd';
import { toggleValue } from '@/lib/filters';
import { DATE_PRECISION_LABELS } from '@/domain/labels';
import { DATE_PRECISIONS, makeEvent, type MediaRef } from '@/domain/schema';
import { newEventId } from '@/lib/ids';
import { MediaUploader } from '@/components/media/MediaUploader';
import { CategoryBadge } from './EventCard';

const EXAMPLES = [
  'Hoje Vicente aprendeu a fazer não com o dedo quando ofereci suco de laranja.',
  'Ontem no parque ele subiu sozinho a escada do escorregador pela primeira vez.',
  'A vovó contou que ele cantou “parabéns” inteiro batendo palmas.',
];

export function QuickAddModal() {
  const open = useUI((s) => s.quickAddOpen);
  const setOpen = useUI((s) => s.setQuickAddOpen);
  const openEvent = useUI((s) => s.openEvent);
  const navigate = useNavigate();
  const today = useToday();
  const categories = useCategories();
  const people = useActivePeople();
  const childName = useData((s) => s.profile.displayName);
  const saveEvent = useData((s) => s.saveEvent);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<QuickDraft | null>(null);
  const [hints, setHints] = useState<string[]>([]);
  const [media, setMedia] = useState<MediaRef[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setText('');
      setDraft(null);
      setHints([]);
      setMedia([]);
    }
  }, [open]);

  const interpret = () => {
    if (!text.trim()) return;
    const result = parseQuickEntry(text, { today, childName, people, categories });
    setDraft(result.draft);
    setHints(result.hints);
  };

  const patch = (p: Partial<QuickDraft>) => setDraft((d) => (d ? { ...d, ...p } : d));

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const event = makeEvent({
        id: newEventId(draft.date),
        date: draft.date,
        datePrecision: draft.datePrecision,
        title: draft.title.trim() || 'Nova memória',
        shortDescription: draft.shortDescription,
        description: draft.description,
        originalReport: draft.originalReport,
        categories: draft.categories,
        primaryCategory: draft.categories[0] ?? null,
        tags: draft.tags,
        people: draft.people,
        importance: draft.importance,
        isFirstTime: draft.isFirstTime,
        achievementPhrase: draft.achievementPhrase,
        sourceType: draft.sourceType,
        source: draft.source,
        media,
      });
      const saved = await saveEvent(event, 'Registro rápido');
      toast({ kind: 'success', title: 'Memória registrada', description: saved.title, action: { label: 'Abrir', onClick: () => openEvent(saved.id) } });
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const toFullForm = () => {
    if (!draft) return;
    setOpen(false);
    navigate('/memoria/nova', { state: { draft: { ...draft, media } } });
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Registro rápido"
      description="Escreva como contaria para alguém. O aplicativo sugere um rascunho estruturado — você revisa antes de salvar."
      size="lg"
      footer={
        draft ? (
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Voltar ao texto
            </Button>
            <Button variant="secondary" icon={<PenLine className="size-4" />} onClick={toFullForm}>
              Formulário completo
            </Button>
            <Button variant="primary" icon={<Sparkles className="size-4" />} onClick={() => void save()} loading={saving} disabled={!draft.title.trim()}>
              Salvar memória
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setOpen(false);
                navigate('/memoria/nova');
              }}
            >
              Abrir formulário completo
            </Button>
            <Button variant="primary" icon={<Wand2 className="size-4" />} onClick={interpret} disabled={!text.trim()}>
              Criar rascunho
            </Button>
          </>
        )
      }
    >
      {!draft ? (
        <div className="space-y-3">
          <Textarea
            data-autofocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) interpret();
            }}
            className="min-h-36 text-[16px]"
            placeholder={`Ex.: ${EXAMPLES[0]}`}
            aria-label="Relato livre"
          />
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => setText(ex)} className="rounded-full border border-line px-3 py-1 text-left text-xs text-ink-soft hover:bg-surface-2">
                {ex}
              </button>
            ))}
          </div>
          <MediaUploader value={media} onChange={setMedia} compact />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl bg-sky/15 p-3 text-xs text-ink-soft">
            <p className="mb-1 flex items-center gap-1.5 font-semibold text-ink">
              <Info className="size-3.5" /> Sugestões geradas por regras locais — revise antes de salvar
            </p>
            <ul className="list-disc space-y-0.5 pl-5">
              {hints.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </div>
          <Field label="Título" htmlFor="qa-title">
            <Input id="qa-title" value={draft.title} onChange={(e) => patch({ title: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Data" htmlFor="qa-date">
              <Input id="qa-date" type="date" value={draft.date ?? ''} onChange={(e) => patch({ date: e.target.value || null })} />
            </Field>
            <Field label="Precisão" htmlFor="qa-precision">
              <Select id="qa-precision" value={draft.datePrecision} onChange={(e) => patch({ datePrecision: e.target.value as QuickDraft['datePrecision'] })}>
                {DATE_PRECISIONS.filter((p) => p !== 'range').map((p) => (
                  <option key={p} value={p}>
                    {DATE_PRECISION_LABELS[p]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Categorias">
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => patch({ categories: toggleValue(draft.categories, c.id) })}
                  aria-pressed={draft.categories.includes(c.id)}
                  className={draft.categories.includes(c.id) ? '' : 'opacity-45 grayscale hover:opacity-80'}
                >
                  <CategoryBadge category={c} size="sm" />
                </button>
              ))}
            </div>
          </Field>
          {people.length > 0 && (
            <Field label="Pessoas presentes">
              <div className="flex flex-wrap gap-1.5">
                {people.map((p) => (
                  <Chip key={p.id} color={p.color ?? undefined} active={draft.people.includes(p.id)} onClick={() => patch({ people: toggleValue(draft.people, p.id) })}>
                    {p.name}
                  </Chip>
                ))}
              </div>
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Switch checked={draft.isFirstTime} onChange={(v) => patch({ isFirstTime: v })} label="Primeira vez" description="Aparece na coleção “Minhas primeiras vezes”." />
            <div>
              <p className="mb-1 text-sm font-semibold text-ink">Importância</p>
              <StarRating value={draft.importance} onChange={(v) => patch({ importance: v })} />
            </div>
          </div>
          {draft.isFirstTime && (
            <Field label="Frase para “Há quanto tempo…”" hint={`Ex.: “Há 20 dias ${childName} ${draft.achievementPhrase || 'aprendeu algo novo'}.”`} htmlFor="qa-phrase">
              <Input id="qa-phrase" value={draft.achievementPhrase ?? ''} onChange={(e) => patch({ achievementPhrase: e.target.value || null })} />
            </Field>
          )}
          <Field label="Tags" hint="Separe por vírgulas" htmlFor="qa-tags">
            <Input
              id="qa-tags"
              value={draft.tags.join(', ')}
              onChange={(e) =>
                patch({
                  tags: e.target.value
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean),
                })
              }
            />
          </Field>
          <Field label="Relato original (guardado como foi escrito)">
            <p className="rounded-2xl bg-surface-2 p-3 text-sm text-ink-soft italic">{draft.originalReport}</p>
          </Field>
          {media.length > 0 && <p className="text-xs text-ink-faint">{media.length} arquivo(s) anexado(s).</p>}
        </div>
      )}
    </Modal>
  );
}
