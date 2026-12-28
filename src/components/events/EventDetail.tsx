import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Copy, Heart, History, MapPin, MessageSquareQuote, Pencil, Quote, Send, Trash2, Users, Link2, Eye, Stethoscope, BookOpenText } from 'lucide-react';
import { Drawer } from '@/components/ui/overlay';
import { Button, Badge, Input, StarRating } from '@/components/ui/primitives';
import { CategoryBadge, FirstTimeSeal } from './EventCard';
import { MediaImage, MediaView, Avatar } from '@/components/media/Media';
import { useData } from '@/stores/data';
import { confirmDialog, toast, useUI } from '@/stores/ui';
import { useBirthDate, useCategoryMap, usePeopleMap } from '@/hooks/useAppData';
import { eventAgeLabel, formatEventDate } from '@/domain/events';
import { DATE_PRECISION_LABELS, SOURCE_TYPE_LABELS, IMPORTANCE_LABELS } from '@/domain/labels';
import type { Category, MediaRef, MemoryEvent } from '@/domain/schema';
import { newId, nowISO } from '@/lib/ids';
import { safeAgeAt, formatAgeLong } from '@/lib/age';
import { formatShortDate } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { Lightbox } from '@/components/media/Lightbox';

const HISTORY_LABELS: Record<string, string> = {
  created: 'Criado',
  updated: 'Editado',
  deleted: 'Movido para a lixeira',
  restored: 'Restaurado',
  imported: 'Importado',
  duplicated: 'Duplicado',
};

function NoteBlock({ icon: Icon, title, children, tone }: { icon: typeof Quote; title: string; children: string; tone: string }) {
  if (!children?.trim()) return null;
  return (
    <section className="rounded-2xl border border-line p-4" style={{ backgroundColor: tone }}>
      <h4 className="mb-1.5 flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-ink-soft uppercase">
        <Icon className="size-3.5" /> {title}
      </h4>
      <p className="text-[14.5px] leading-relaxed whitespace-pre-line text-ink">{children}</p>
    </section>
  );
}

export function EventDetailBody({ event }: { event: MemoryEvent }) {
  const birthDate = useBirthDate();
  const cats = useCategoryMap();
  const people = usePeopleMap();
  const events = useData((s) => s.events);
  const saveEvent = useData((s) => s.saveEvent);
  const openEvent = useUI((s) => s.openEvent);
  const [comment, setComment] = useState('');
  const [author, setAuthor] = useState('');
  const [lightbox, setLightbox] = useState<number | null>(null);
  const age = safeAgeAt(birthDate, event.date);
  const visualMedia = event.media.filter((m) => m.type === 'photo' || m.type === 'video');
  const otherMedia = event.media.filter((m) => m.type === 'audio' || m.type === 'document');
  const related = useMemo(() => event.relatedEvents.map((id) => events.find((e) => e.id === id && !e.deletedAt)).filter(Boolean) as MemoryEvent[], [event.relatedEvents, events]);
  const relatedBack = useMemo(() => events.filter((e) => !e.deletedAt && e.relatedEvents.includes(event.id) && !event.relatedEvents.includes(e.id)), [events, event]);
  const recorder = event.recordedBy ? people.get(event.recordedBy) : null;

  const addComment = async () => {
    if (!comment.trim()) return;
    await saveEvent(
      { ...event, comments: [...event.comments, { id: newId('com'), author: author.trim() || 'Família', personId: null, text: comment.trim(), createdAt: nowISO() }] },
      'Comentário adicionado',
    );
    setComment('');
  };

  return (
    <div className="space-y-5 p-5">
      {visualMedia.length > 0 && (
        <div className={cn('grid gap-2', visualMedia.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
          {visualMedia.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setLightbox(i)}
              className={cn('overflow-hidden rounded-2xl', visualMedia.length === 3 && i === 0 && 'col-span-2')}
              aria-label={`Ver ${m.type === 'video' ? 'vídeo' : 'foto'} em tela cheia`}
            >
              <MediaImage media={m} variant="full" className="max-h-80 w-full" />
            </button>
          ))}
        </div>
      )}
      <div>
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {event.categories
            .map((id) => cats.get(id))
            .filter(Boolean)
            .map((c) => (
              <CategoryBadge key={(c as Category).id} category={c as Category} size="sm" />
            ))}
          {event.isFirstTime && <FirstTimeSeal />}
        </div>
        <h2 className="font-display text-[28px] leading-tight text-ink">{event.title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
          <span>{formatEventDate(event)}</span>
          {age && (
            <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold">
              {event.datePrecision === 'exact' ? formatAgeLong(age) : eventAgeLabel(event, birthDate)}
            </span>
          )}
          <Badge>{DATE_PRECISION_LABELS[event.datePrecision]}</Badge>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <StarRating value={event.importance} size={16} />
          <span className="text-xs text-ink-faint">{IMPORTANCE_LABELS[event.importance]}</span>
        </div>
      </div>

      {event.shortDescription && event.shortDescription !== event.description && (
        <p className="font-display text-lg leading-relaxed text-ink-soft italic">{event.shortDescription}</p>
      )}

      <NoteBlock icon={Eye} title="O que aconteceu (fato observado)" tone="transparent">
        {event.description}
      </NoteBlock>
      <NoteBlock icon={MessageSquareQuote} title="Relato original" tone="rgb(168 200 232 / 0.12)">
        {event.originalReport}
      </NoteBlock>
      {event.parentNotes?.trim() && (
        <blockquote className="relative rounded-2xl bg-honey/20 px-5 py-4">
          <Quote className="absolute top-3 left-3 size-5 text-gold/60" aria-hidden />
          <p className="pl-6 font-display text-[17px] leading-relaxed text-ink italic">{event.parentNotes}</p>
          <footer className="mt-1 pl-6 text-xs text-ink-faint">Palavras dos pais</footer>
        </blockquote>
      )}
      <NoteBlock icon={Stethoscope} title="Observações sobre desenvolvimento (interpretação)" tone="rgb(184 166 217 / 0.12)">
        {event.developmentNotes}
      </NoteBlock>

      {otherMedia.length > 0 && (
        <div className="space-y-2">
          {otherMedia.map((m) => (
            <div key={m.id}>
              <MediaView media={m} />
              {m.caption && <p className="mt-1 text-xs text-ink-faint">{m.caption}</p>}
            </div>
          ))}
        </div>
      )}

      <dl className="grid gap-3 rounded-2xl bg-surface-2/70 p-4 text-sm sm:grid-cols-2">
        {event.location?.name && (
          <div>
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-faint">
              <MapPin className="size-3.5" /> Local
            </dt>
            <dd className="mt-0.5 text-ink" data-sensitive="text">
              {event.location.name}
            </dd>
          </div>
        )}
        {event.people.length > 0 && (
          <div>
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-faint">
              <Users className="size-3.5" /> Pessoas presentes
            </dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {event.people.map((id) => {
                const p = people.get(id);
                return (
                  <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-1 py-0.5 pr-2.5 text-xs font-semibold text-ink">
                    {p && <Avatar person={p} size={20} />} {p?.name ?? id}
                  </span>
                );
              })}
            </dd>
          </div>
        )}
        <div>
          <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-faint">
            <BookOpenText className="size-3.5" /> Origem do registro
          </dt>
          <dd className="mt-0.5 text-ink">
            {SOURCE_TYPE_LABELS[event.sourceType]}
            {event.source && ` · ${event.source}`}
            {recorder && ` · registrado por ${recorder.name}`}
          </dd>
        </div>
        {event.tags.length > 0 && (
          <div>
            <dt className="text-xs font-semibold text-ink-faint">Tags</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {event.tags.map((t) => (
                <Badge key={t}>#{t}</Badge>
              ))}
            </dd>
          </div>
        )}
      </dl>

      {(related.length > 0 || relatedBack.length > 0) && (
        <section>
          <h4 className="mb-2 flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-ink-faint uppercase">
            <Link2 className="size-3.5" /> Memórias relacionadas
          </h4>
          <div className="flex flex-col gap-1">
            {[...related, ...relatedBack].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openEvent(r.id)}
                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-surface-2"
              >
                <span className="truncate font-semibold text-ink">{r.title}</span>
                <span className="shrink-0 text-xs text-ink-faint">{formatEventDate(r, 'short')}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h4 className="mb-2 text-[11px] font-bold tracking-[0.14em] text-ink-faint uppercase">Comentários da família</h4>
        <div className="space-y-2">
          {event.comments.map((c) => (
            <div key={c.id} className="rounded-2xl bg-surface-2/70 px-4 py-3">
              <p className="text-sm text-ink">{c.text}</p>
              <p className="mt-1 text-[11px] text-ink-faint">
                {c.author} · {formatShortDate(c.createdAt.slice(0, 10))}
              </p>
            </div>
          ))}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input className="h-10 sm:w-36" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Quem escreve" aria-label="Autor do comentário" />
            <Input
              className="h-10 flex-1"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void addComment()}
              placeholder="Escreva um comentário…"
              aria-label="Comentário"
            />
            <Button size="md" icon={<Send className="size-4" />} onClick={() => void addComment()} disabled={!comment.trim()}>
              Enviar
            </Button>
          </div>
        </div>
      </section>

      <details className="rounded-2xl border border-line">
        <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-xs font-bold tracking-[0.12em] text-ink-faint uppercase">
          <History className="size-3.5" /> Histórico de alterações ({event.history.length})
        </summary>
        <ol className="space-y-1.5 border-t border-line px-4 py-3 text-xs text-ink-soft">
          {[...event.history].reverse().map((h, i) => (
            <li key={i}>
              <span className="font-semibold text-ink">{HISTORY_LABELS[h.action] ?? h.action}</span> · {new Date(h.at).toLocaleString('pt-BR')}
              {h.fields.length > 0 && <span className="text-ink-faint"> — campos: {h.fields.join(', ')}</span>}
              {h.note && <span className="text-ink-faint"> — {h.note}</span>}
            </li>
          ))}
        </ol>
      </details>
      {lightbox !== null && <Lightbox items={visualMedia.map((m) => ({ media: m as MediaRef, event }))} index={lightbox} onClose={() => setLightbox(null)} onIndex={setLightbox} />}
    </div>
  );
}

export function EventDetailDrawer() {
  const id = useUI((s) => s.selectedEventId);
  const openEvent = useUI((s) => s.openEvent);
  const event = useData((s) => s.events.find((e) => e.id === id));
  const softDelete = useData((s) => s.softDelete);
  const restore = useData((s) => s.restore);
  const duplicate = useData((s) => s.duplicateEvent);
  const toggleFavorite = useData((s) => s.toggleFavorite);
  const navigate = useNavigate();

  const remove = async () => {
    if (!event) return;
    const ok = await confirmDialog({
      title: 'Mover para a lixeira?',
      description: `“${event.title}” sairá das visualizações. Você pode restaurá-la depois em Backup e dados → Lixeira.`,
      confirmLabel: 'Mover para a lixeira',
      tone: 'danger',
    });
    if (!ok) return;
    await softDelete('events', event.id);
    openEvent(null);
    toast({ kind: 'info', title: 'Memória movida para a lixeira', action: { label: 'Desfazer', onClick: () => void restore('events', event.id) } });
  };

  return (
    <Drawer
      open={!!event}
      onClose={() => openEvent(null)}
      title={event ? 'Memória' : ''}
      width="max-w-2xl"
      footer={
        event && (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                icon={<Heart className={cn('size-4', event.isFavorite && 'fill-rose text-rose-deep')} />}
                onClick={() => void toggleFavorite(event.id)}
              >
                {event.isFavorite ? 'Favorito' : 'Favoritar'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<Copy className="size-4" />}
                onClick={async () => {
                  const copy = await duplicate(event.id);
                  if (copy) {
                    toast({ kind: 'success', title: 'Memória duplicada' });
                    openEvent(copy.id);
                  }
                }}
              >
                Duplicar
              </Button>
              <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} onClick={() => void remove()}>
                Excluir
              </Button>
            </div>
            <Button
              variant="primary"
              size="sm"
              icon={<Pencil className="size-4" />}
              onClick={() => {
                openEvent(null);
                navigate(`/memoria/${encodeURIComponent(event.id)}/editar`);
              }}
            >
              Editar
            </Button>
          </div>
        )
      }
    >
      {event && <EventDetailBody event={event} />}
    </Drawer>
  );
}
