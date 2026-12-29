import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useBeforeUnload } from 'react-router';
import { ArrowLeft, Copy, Eye, EyeOff, History, LocateFixed, Save, Trash2, Undo2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Field, Input, Segmented, Select, StarRating, Switch, Textarea } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { MediaUploader, deleteStoredMedia } from '@/components/media/MediaUploader';
import { EventCard } from '@/components/events/EventCard';
import { EventDetailBody } from '@/components/events/EventDetail';
import { CategoryPicker, ChipInput, DateField, PeoplePicker, RelatedPicker, type DateValue } from '@/components/events/EventFormParts';
import { useData } from '@/stores/data';
import { confirmDialog, toast, useUI } from '@/stores/ui';
import { useActiveEvents, useActivePeople, useBirthDate, useCategories, useToday } from '@/hooks/useAppData';
import { getDraft, putDraft, removeDraft, type StoredDraft } from '@/services/drafts';
import { eventSchema, SOURCE_TYPES, type MemoryEvent } from '@/domain/schema';
import { importanceLabel, SOURCE_TYPE_LABELS } from '@/domain/labels';
import { isValidISODate, diffDays } from '@/lib/dates';
import { newEventId } from '@/lib/ids';
import { formatAgeLong, ageAt } from '@/lib/age';
import type { QuickDraft } from '@/lib/quickAdd';
import type { MediaRef } from '@/domain/schema';

function blankEvent(today: string): MemoryEvent {
  const base = eventSchema.parse({ id: newEventId(today), date: today, title: '—' });
  return { ...base, title: '' };
}

function fromQuickDraft(d: QuickDraft & { media?: MediaRef[] }, today: string): MemoryEvent {
  return {
    ...blankEvent(d.date ?? today),
    date: d.date,
    datePrecision: d.datePrecision,
    title: d.title,
    shortDescription: d.shortDescription,
    description: d.description,
    originalReport: d.originalReport,
    categories: d.categories,
    primaryCategory: d.categories[0] ?? null,
    people: d.people,
    tags: d.tags,
    isFirstTime: d.isFirstTime,
    importance: d.importance,
    achievementPhrase: d.achievementPhrase,
    sourceType: d.sourceType,
    source: d.source,
    media: d.media ?? [],
  };
}

function sameForm(a: MemoryEvent, b: MemoryEvent) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function timeLabel(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-xl text-ink">{title}</h2>
      {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </Card>
  );
}

export default function EventFormPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const today = useToday();
  const birthDate = useBirthDate();
  const allEvents = useData((s) => s.events);
  const activeEvents = useActiveEvents();
  const categories = useCategories();
  const people = useActivePeople();
  const saveEvent = useData((s) => s.saveEvent);
  const softDelete = useData((s) => s.softDelete);
  const duplicateEvent = useData((s) => s.duplicateEvent);
  const openEvent = useUI((s) => s.openEvent);

  const existing = useMemo(() => (id ? (allEvents.find((e) => e.id === id) ?? null) : null), [id, allEvents]);
  const draftKey = id ?? 'new';
  const isNew = !id;

  const initialRef = useRef<MemoryEvent | null>(null);
  const [form, setForm] = useState<MemoryEvent | null>(null);
  const formId = form?.id ?? '';
  const formRelated = form?.relatedEvents;
  const relatedBack = useMemo(
    () => (formId ? activeEvents.filter((e) => e.id !== formId && e.relatedEvents.includes(formId) && !(formRelated ?? []).includes(e.id)) : []),
    [activeEvents, formId, formRelated],
  );
  const [pendingDraft, setPendingDraft] = useState<StoredDraft | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const savedRef = useRef(false);

  // Inicialização: evento existente, rascunho vindo do registro rápido, ou em branco.
  useEffect(() => {
    if (form) return;
    if (id && !existing) return;
    const stateDraft = (location.state as { draft?: QuickDraft & { media?: MediaRef[] } } | null)?.draft;
    const initial = existing ? structuredClone(existing) : stateDraft ? fromQuickDraft(stateDraft, today) : blankEvent(today);
    // Referência para detectar alterações: o próprio estado inicial (um rascunho do registro rápido conta como alteração).
    initialRef.current = existing ? structuredClone(existing) : stateDraft ? { ...blankEvent(today), id: initial.id } : structuredClone(initial);
    setForm(initial);
    if (!stateDraft) {
      void getDraft(draftKey)
        .then((d) => {
          if (!d?.form) return;
          if (existing && existing.updatedAt && d.savedAt <= existing.updatedAt) return;
          if (sameForm(d.form, initial)) return;
          setPendingDraft(d);
        })
        .catch(() => undefined);
    }
  }, [existing, id, location.state, today, draftKey, form]);

  const dirty = useMemo(() => !!form && !!initialRef.current && !sameForm(form, initialRef.current), [form]);

  // Rascunho automático (fica no armazenamento do espaço ativo — criptografado no cofre).
  useEffect(() => {
    if (!form || !dirty || pendingDraft || savedRef.current) return;
    const t = window.setTimeout(() => {
      const savedAt = new Date().toISOString();
      void putDraft(draftKey, { savedAt, form })
        .then(() => setDraftSavedAt(savedAt))
        .catch(() => undefined);
    }, 900);
    return () => window.clearTimeout(t);
  }, [form, dirty, draftKey, pendingDraft]);

  useBeforeUnload(
    useCallback(
      (e: BeforeUnloadEvent) => {
        if (dirty && !savedRef.current) e.preventDefault();
      },
      [dirty],
    ),
  );

  const patch = (p: Partial<MemoryEvent>) => setForm((f) => (f ? { ...f, ...p } : f));

  const clearDraft = async () => {
    await removeDraft(draftKey).catch(() => undefined);
    setDraftSavedAt(null);
  };

  // Validação
  const errors = useMemo(() => {
    const out: Record<string, string> = {};
    if (!form) return out;
    if (!form.title.trim()) out.title = 'Dê um título para a memória.';
    if (form.datePrecision !== 'unknown') {
      if (!form.date) out.date = 'Informe a data ou escolha “Data desconhecida”.';
      else if (!isValidISODate(form.date)) out.date = 'Data inválida.';
    } else if (form.date && !isValidISODate(form.date)) out.date = 'Data inválida.';
    if (form.datePrecision === 'range' && form.date && form.dateEnd && form.dateEnd < form.date) out.date = 'O fim do intervalo precisa ser depois do início.';
    if (form.location?.latitude != null && (form.location.latitude < -90 || form.location.latitude > 90)) out.location = 'Latitude inválida.';
    if (form.location?.longitude != null && (form.location.longitude < -180 || form.location.longitude > 180)) out.location = 'Longitude inválida.';
    return out;
  }, [form]);

  const warnings = useMemo(() => {
    const out: string[] = [];
    if (!form?.date || !isValidISODate(form.date)) return out;
    if (diffDays(today, form.date) > 0) out.push('A data está no futuro.');
    if (birthDate && form.date < birthDate) out.push('A data é anterior ao nascimento — será exibida como gestação/antes do nascimento.');
    return out;
  }, [form?.date, today, birthDate]);

  if (id && !existing) {
    return (
      <div className="px-4 py-10">
        <EmptyState
          kind="telescope"
          title="Memória não encontrada"
          description="Ela pode ter sido removida definitivamente ou pertencer a outro espaço de dados."
          action={<Button onClick={() => navigate('/')}>Voltar ao início</Button>}
        />
      </div>
    );
  }
  if (!form) return null;

  const dateValue: DateValue = { date: form.date, datePrecision: form.datePrecision, dateEnd: form.dateEnd };
  const ageLabel = form.date && birthDate && isValidISODate(form.date) && form.date >= birthDate ? formatAgeLong(ageAt(birthDate, form.date)) : null;
  const canSave = Object.keys(errors).length === 0;

  const submit = async () => {
    setSubmitted(true);
    if (!canSave) {
      toast({ kind: 'error', title: 'Revise os campos destacados', description: Object.values(errors)[0] });
      return;
    }
    setSaving(true);
    try {
      const candidate: MemoryEvent = {
        ...form,
        id: isNew ? newEventId(form.date) : form.id,
        title: form.title.trim(),
        dateEnd: form.datePrecision === 'range' ? form.dateEnd : null,
        achievementPhrase: form.isFirstTime && form.achievementPhrase?.trim() ? form.achievementPhrase.trim() : form.isFirstTime ? null : form.achievementPhrase,
        location: form.location && (form.location.name?.trim() || form.location.latitude != null) ? { ...form.location, name: form.location.name?.trim() || null } : null,
      };
      const parsed = eventSchema.safeParse(candidate);
      if (!parsed.success) {
        toast({ kind: 'error', title: 'Não foi possível validar a memória', description: parsed.error.issues[0]?.message });
        return;
      }
      savedRef.current = true;
      const saved = await saveEvent(parsed.data, isNew ? 'Criado no formulário' : undefined);
      await clearDraft();
      // A relação fica só nesta memória: detalhe, árvore e linhas do tempo já a mostram nos dois sentidos.
      // (Gravar a volta na outra memória a marcaria como editada aqui, e uma reimportação deixaria de corrigi-la.)
      toast({ kind: 'success', title: isNew ? 'Memória registrada' : 'Alterações salvas', description: saved.title });
      navigate(-1);
      window.setTimeout(() => openEvent(saved.id), 120);
    } catch (err) {
      savedRef.current = false;
      toast({ kind: 'error', title: 'Erro ao salvar', description: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  };

  const discard = async () => {
    if (dirty) {
      const ok = await confirmDialog({ title: 'Descartar alterações?', description: 'O rascunho automático também será apagado.', confirmLabel: 'Descartar', tone: 'danger' });
      if (!ok) return;
    }
    // Mídias enviadas nesta edição e não salvas são removidas do armazenamento.
    const original = new Set((initialRef.current?.media ?? []).map((m) => m.id));
    for (const m of form.media) if (!original.has(m.id)) await deleteStoredMedia(m).catch(() => undefined);
    savedRef.current = true;
    await clearDraft();
    navigate(-1);
  };

  const remove = async () => {
    if (!existing) return;
    const ok = await confirmDialog({
      title: 'Mover para a lixeira?',
      description: 'Você poderá restaurar esta memória em Backup e dados › Lixeira.',
      confirmLabel: 'Mover para a lixeira',
      tone: 'danger',
    });
    if (!ok) return;
    savedRef.current = true;
    await softDelete('events', existing.id);
    await clearDraft();
    toast({ kind: 'info', title: 'Memória movida para a lixeira', action: { label: 'Desfazer', onClick: () => void useData.getState().restore('events', existing.id) } });
    navigate('/');
  };

  const duplicate = async () => {
    if (!existing) return;
    const copy = await duplicateEvent(existing.id);
    if (copy) {
      toast({ kind: 'success', title: 'Memória duplicada' });
      navigate(`/memoria/${copy.id}/editar`, { replace: true });
      setForm(null);
    }
  };

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      toast({ kind: 'error', title: 'Localização indisponível neste navegador' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        patch({ location: { name: form.location?.name ?? null, latitude: Number(pos.coords.latitude.toFixed(5)), longitude: Number(pos.coords.longitude.toFixed(5)) } });
        toast({ kind: 'success', title: 'Coordenadas preenchidas', description: 'Elas ficam neste navegador.' });
      },
      () => toast({ kind: 'error', title: 'Não foi possível obter a localização' }),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  const locationNames = Array.from(new Set(allEvents.map((e) => e.location?.name).filter((n): n is string => !!n))).sort();
  const tagSuggestions = Array.from(new Set(allEvents.flatMap((e) => e.tags))).sort();
  const subSuggestions = Array.from(new Set(categories.filter((c) => form.categories.includes(c.id)).flatMap((c) => c.subcategories)));

  return (
    <div>
      <PageHeader
        eyebrow={isNew ? 'Nova memória' : 'Editar memória'}
        title={isNew ? 'Registrar uma memória' : form.title || 'Sem título'}
        description={isNew ? 'Só o título e a data são necessários. O resto pode ser completado depois.' : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => void discard()}>
              Voltar
            </Button>
            {!isNew && (
              <>
                <Button variant="ghost" icon={<Copy className="size-4" />} onClick={() => void duplicate()}>
                  Duplicar
                </Button>
                <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => void remove()}>
                  Excluir
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="px-4 sm:px-6 lg:px-10">
        {pendingDraft && (
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-honey/60 bg-honey/20 px-4 py-3 text-sm">
            <History className="size-4 text-ink" />
            <p className="min-w-0 flex-1 text-ink">
              Há um rascunho automático não salvo de {new Date(pendingDraft.savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.
            </p>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setForm(pendingDraft.form);
                setPendingDraft(null);
              }}
            >
              Restaurar rascunho
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setPendingDraft(null);
                void clearDraft();
              }}
            >
              Descartar
            </Button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            noValidate
          >
            <Section title="O essencial">
              <Field label="Título" htmlFor="ev-title" error={submitted ? errors.title : null} hint="Curto e afetivo — ex.: “Primeiros passos sozinho”.">
                <Input id="ev-title" value={form.title} maxLength={140} onChange={(e) => patch({ title: e.target.value })} autoFocus={isNew && !form.title} required />
              </Field>
              <DateField value={dateValue} onChange={(v) => patch(v)} error={submitted ? errors.date : null} />
              {(ageLabel || warnings.length > 0) && (
                <div className="space-y-1 text-xs">
                  {ageLabel && (
                    <p className="text-ink-soft">
                      Idade nesse dia: <strong className="text-ink">{ageLabel}</strong>
                    </p>
                  )}
                  {warnings.map((w) => (
                    <p key={w} className="text-terracotta-deep dark:text-terracotta">
                      {w}
                    </p>
                  ))}
                </div>
              )}
              <Field label="Categorias" hint="Uma memória pode pertencer a várias áreas. A primeira escolhida é a principal.">
                <CategoryPicker
                  categories={categories}
                  value={form.categories}
                  primary={form.primaryCategory}
                  onChange={(ids, primary) => patch({ categories: ids, primaryCategory: primary })}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Importância afetiva" hint={importanceLabel(form.importance)}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StarRating value={form.importance} onChange={(v) => patch({ importance: v })} size={24} />
                    {form.importance !== null && (
                      <Button size="sm" variant="ghost" onClick={() => patch({ importance: null })}>
                        Deixar sem informar
                      </Button>
                    )}
                  </div>
                </Field>
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">É uma primeira vez?</p>
                    <p className="mt-0.5 mb-1.5 text-xs text-ink-faint">Aparece em Primeiras vezes e em “Há quanto tempo…”.</p>
                    <Segmented
                      size="sm"
                      ariaLabel="É uma primeira vez?"
                      value={form.isFirstTime === null ? 'unset' : form.isFirstTime ? 'yes' : 'no'}
                      onChange={(v) => patch({ isFirstTime: v === 'unset' ? null : v === 'yes' })}
                      options={[
                        { value: 'yes', label: 'Sim' },
                        { value: 'no', label: 'Não' },
                        { value: 'unset', label: 'Não informado' },
                      ]}
                    />
                  </div>
                  <Switch checked={form.isFavorite} onChange={(v) => patch({ isFavorite: v })} label="Favorita" />
                </div>
              </div>
              {form.isFirstTime && (
                <Field label="Frase da conquista" htmlFor="ev-ach" optional hint="Completa a frase “Há 120 dias Vicente …”. Ex.: “deu os primeiros passos sozinho”.">
                  <Input id="ev-ach" value={form.achievementPhrase ?? ''} onChange={(e) => patch({ achievementPhrase: e.target.value || null })} />
                </Field>
              )}
            </Section>

            <Section title="O que aconteceu" description="Fatos, relatos e interpretações ficam separados — assim a história continua fiel ao que foi observado.">
              <Field label="Resumo de uma linha" htmlFor="ev-short" optional>
                <Input id="ev-short" value={form.shortDescription} maxLength={220} onChange={(e) => patch({ shortDescription: e.target.value })} />
              </Field>
              <Field label="O fato observado" htmlFor="ev-desc" optional hint="O que aconteceu, de forma objetiva.">
                <Textarea id="ev-desc" rows={4} value={form.description} onChange={(e) => patch({ description: e.target.value })} />
              </Field>
              <Field label="Relato original" htmlFor="ev-orig" optional hint="Como a história foi contada, com as palavras de quem contou.">
                <Textarea id="ev-orig" rows={3} value={form.originalReport} onChange={(e) => patch({ originalReport: e.target.value })} />
              </Field>
              <Field label="Palavras dos pais" htmlFor="ev-parents" optional hint="Sentimentos e lembranças — aparecem como citações no livro.">
                <Textarea id="ev-parents" rows={3} value={form.parentNotes} onChange={(e) => patch({ parentNotes: e.target.value })} />
              </Field>
              <Field
                label="Interpretação (opcional)"
                htmlFor="ev-dev"
                optional
                hint="Leituras pessoais sobre o momento. Não é avaliação clínica; fica claramente separada dos fatos."
              >
                <Textarea id="ev-dev" rows={2} value={form.developmentNotes} onChange={(e) => patch({ developmentNotes: e.target.value })} />
              </Field>
            </Section>

            <Section title="Fotos, vídeos e áudios" description="Os arquivos ficam neste aparelho. Metadados de localização das fotos são removidos ao processar.">
              <MediaUploader value={form.media} onChange={(media) => patch({ media })} />
            </Section>

            <Section title="Pessoas e lugar">
              <Field label="Quem estava junto">
                <PeoplePicker people={people} value={form.people} onChange={(ids) => patch({ people: ids })} />
              </Field>
              <Field label="Local" htmlFor="ev-loc" optional error={errors.location}>
                <Input
                  id="ev-loc"
                  list="ev-loc-list"
                  value={form.location?.name ?? ''}
                  onChange={(e) => patch({ location: { latitude: form.location?.latitude ?? null, longitude: form.location?.longitude ?? null, name: e.target.value || null } })}
                  placeholder="Ex.: Casa da vovó"
                />
                <datalist id="ev-loc-list">
                  {locationNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </Field>
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <Field label="Latitude" htmlFor="ev-lat" optional>
                  <Input
                    id="ev-lat"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={form.location?.latitude ?? ''}
                    onChange={(e) =>
                      patch({
                        location: {
                          name: form.location?.name ?? null,
                          longitude: form.location?.longitude ?? null,
                          latitude: e.target.value === '' ? null : Number(e.target.value),
                        },
                      })
                    }
                  />
                </Field>
                <Field label="Longitude" htmlFor="ev-lng" optional>
                  <Input
                    id="ev-lng"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={form.location?.longitude ?? ''}
                    onChange={(e) =>
                      patch({
                        location: {
                          name: form.location?.name ?? null,
                          latitude: form.location?.latitude ?? null,
                          longitude: e.target.value === '' ? null : Number(e.target.value),
                        },
                      })
                    }
                  />
                </Field>
                <Button icon={<LocateFixed className="size-4" />} onClick={useMyLocation} className="mb-0.5">
                  Usar minha localização
                </Button>
              </div>
              <p className="-mt-2 text-xs text-ink-faint">
                Coordenadas são opcionais. As digitadas aqui ficam neste navegador e nunca são enviadas a terceiros; as que estão no arquivo de dados do site são públicas.
              </p>
            </Section>

            <Section title="Organização">
              <Field label="Etiquetas" optional hint="Enter ou vírgula para adicionar.">
                <ChipInput label="Etiquetas" value={form.tags} onChange={(tags) => patch({ tags })} suggestions={tagSuggestions} placeholder="parque, banho, vovó…" />
              </Field>
              <Field label="Subcategorias" optional>
                <ChipInput
                  label="Subcategorias"
                  value={form.subcategories}
                  onChange={(subcategories) => patch({ subcategories })}
                  suggestions={subSuggestions}
                  placeholder="Ex.: equilíbrio"
                />
              </Field>
              <Field
                label="Memórias relacionadas"
                optional
                hint="Ex.: “engatinhou” relacionado a “primeiros passos”. A relação aparece nas duas memórias e forma galhos na árvore de conquistas."
              >
                <RelatedPicker events={activeEvents} selfId={form.id} value={form.relatedEvents} onChange={(relatedEvents) => patch({ relatedEvents })} />
                {relatedBack.length > 0 && (
                  <p className="mt-2 text-xs text-ink-faint">
                    Também relacionada a partir de {relatedBack.map((e) => `“${e.title}”`).join(', ')} —{' '}
                    {relatedBack.length === 1 ? 'essa relação é editada' : 'essas relações são editadas'} na outra memória.
                  </p>
                )}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tipo de origem" htmlFor="ev-stype">
                  <Select id="ev-stype" value={form.sourceType ?? ''} onChange={(e) => patch({ sourceType: (e.target.value || null) as MemoryEvent['sourceType'] })}>
                    <option value="">Não informado</option>
                    {SOURCE_TYPES.map((s) => (
                      <option key={s} value={s}>
                        {SOURCE_TYPE_LABELS[s]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Origem" htmlFor="ev-src" optional>
                  <Input id="ev-src" value={form.source} onChange={(e) => patch({ source: e.target.value })} placeholder="Ex.: Relato da avó" />
                </Field>
                <Field label="Registrado por" htmlFor="ev-rec" optional>
                  <Select id="ev-rec" value={form.recordedBy ?? ''} onChange={(e) => patch({ recordedBy: e.target.value || null })}>
                    <option value="">—</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Visibilidade" htmlFor="ev-vis" hint="Preparado para o futuro compartilhamento familiar. Hoje tudo é local.">
                  <Select id="ev-vis" value={form.visibility} onChange={(e) => patch({ visibility: e.target.value as MemoryEvent['visibility'] })}>
                    <option value="private">Somente eu</option>
                    <option value="family">Família (quando houver compartilhamento)</option>
                  </Select>
                </Field>
              </div>
            </Section>

            <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
          </form>

          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            <Card className="p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-ink">Prévia</p>
                <Button size="sm" variant="ghost" icon={preview ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} onClick={() => setPreview((v) => !v)}>
                  {preview ? 'Resumo' : 'Detalhada'}
                </Button>
              </div>
              <div className="mt-3">
                {preview ? (
                  <EventDetailBody event={{ ...form, title: form.title || 'Sem título' }} />
                ) : (
                  <EventCard event={{ ...form, title: form.title || 'Sem título' }} variant="timeline" onOpen={() => setPreview(true)} />
                )}
              </div>
            </Card>
            <div className="hidden space-y-2 lg:block">
              <Button variant="primary" size="lg" className="w-full" icon={<Save className="size-4" />} onClick={() => void submit()} disabled={saving}>
                {saving ? 'Salvando…' : isNew ? 'Salvar memória' : 'Salvar alterações'}
              </Button>
              <Button variant="ghost" className="w-full" icon={<Undo2 className="size-4" />} onClick={() => void discard()}>
                Descartar
              </Button>
              <p className="text-center text-xs text-ink-faint" aria-live="polite">
                {draftSavedAt ? `Rascunho salvo automaticamente às ${timeLabel(draftSavedAt)}` : dirty ? 'Alterações ainda não salvas' : 'Nenhuma alteração'}
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Barra fixa no celular */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-4 pt-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2 pb-3">
          <p className="min-w-0 flex-1 truncate text-xs text-ink-faint">{draftSavedAt ? `Rascunho salvo ${timeLabel(draftSavedAt)}` : dirty ? 'Não salvo' : ''}</p>
          <Button variant="ghost" onClick={() => void discard()}>
            Descartar
          </Button>
          <Button variant="primary" icon={<Save className="size-4" />} onClick={() => void submit()} disabled={saving}>
            Salvar
          </Button>
        </div>
      </div>
    </div>
  );
}
