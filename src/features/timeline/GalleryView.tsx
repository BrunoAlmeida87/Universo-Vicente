/**
 * Galeria masonry de fotos, vídeos e áudios das memórias filtradas, com tela
 * cheia, apresentação de slides, filtro por pessoas e carregamento progressivo.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Music, Play, PlayCircle } from 'lucide-react';
import { Button, Chip, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { MediaImage, Avatar } from '@/components/media/Media';
import { Lightbox, type LightboxItem } from '@/components/media/Lightbox';
import { useActivePeople, useBirthDate } from '@/hooks/useAppData';
import { eventAgeLabel, formatEventDate, sortEvents } from '@/domain/events';
import { pluralize } from '@/lib/text';
import type { MemoryEvent } from '@/domain/schema';

type Kind = 'todos' | 'photo' | 'video' | 'audio';
const PAGE = 48;

export function collectMedia(events: MemoryEvent[], order: 'asc' | 'desc' = 'desc'): LightboxItem[] {
  const out: LightboxItem[] = [];
  for (const e of sortEvents(events, order)) for (const m of e.media) if (m.type !== 'document') out.push({ media: m, event: e });
  return out;
}

export default function GalleryView({ events }: { events: MemoryEvent[] }) {
  const people = useActivePeople();
  const birthDate = useBirthDate();
  const [kind, setKind] = useState<Kind>('todos');
  const [who, setWho] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const all = useMemo(() => collectMedia(events), [events]);
  const peopleWithMedia = useMemo(() => {
    const ids = new Set(all.flatMap((i) => [...i.media.people, ...i.event.people]));
    return people.filter((p) => ids.has(p.id));
  }, [all, people]);
  const items = useMemo(
    () =>
      all.filter((i) => {
        if (kind !== 'todos' && i.media.type !== kind) return false;
        if (who.length) {
          const present = new Set([...i.media.people, ...i.event.people]);
          if (!who.every((p) => present.has(p))) return false;
        }
        return true;
      }),
    [all, kind, who],
  );
  useEffect(() => setLimit(PAGE), [kind, who, events]);

  // Carregamento progressivo ao rolar
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setLimit((l) => l + PAGE), { rootMargin: '800px' });
    io.observe(el);
    return () => io.disconnect();
  }, [items.length]);

  const counts = useMemo(
    () => ({
      photo: all.filter((i) => i.media.type === 'photo').length,
      video: all.filter((i) => i.media.type === 'video').length,
      audio: all.filter((i) => i.media.type === 'audio').length,
    }),
    [all],
  );

  if (!all.length) {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        <EmptyState
          kind="telescope"
          title="Nenhuma foto ou vídeo por aqui"
          description="Adicione fotos, vídeos ou áudios às memórias — eles ficam guardados apenas neste aparelho."
        />
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-10">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented<Kind>
          ariaLabel="Tipo de mídia"
          size="sm"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'todos', label: `Tudo · ${all.length}` },
            { value: 'photo', label: `Fotos · ${counts.photo}` },
            { value: 'video', label: `Vídeos · ${counts.video}` },
            { value: 'audio', label: `Áudios · ${counts.audio}` },
          ]}
        />
        <Button
          size="sm"
          variant="gold"
          icon={<PlayCircle className="size-4" />}
          disabled={!items.length}
          onClick={() => {
            setAutoPlay(true);
            setOpen(0);
          }}
        >
          Apresentação
        </Button>
      </div>
      {peopleWithMedia.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por pessoas">
          <span className="mr-1 text-xs font-semibold text-ink-faint">Com:</span>
          {peopleWithMedia.map((p) => (
            <Chip key={p.id} active={who.includes(p.id)} onClick={() => setWho((w) => (w.includes(p.id) ? w.filter((x) => x !== p.id) : [...w, p.id]))}>
              <span className="inline-flex items-center gap-1.5">
                <Avatar person={p} size={18} />
                {p.nickname ?? p.name}
              </span>
            </Chip>
          ))}
          {who.length > 0 && (
            <button type="button" className="ml-1 text-xs font-semibold text-ink-soft underline" onClick={() => setWho([])}>
              limpar
            </button>
          )}
        </div>
      )}

      {items.length ? (
        <div className="columns-2 gap-3 sm:columns-3 xl:columns-4 2xl:columns-5 [&>*]:mb-3">
          {items.slice(0, limit).map((it, i) => {
            const ratio = it.media.width && it.media.height ? it.media.width / it.media.height : it.media.type === 'audio' ? 2.2 : 1;
            return (
              <button
                key={`${it.event.id}-${it.media.id}`}
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setOpen(i);
                }}
                className="group relative block w-full break-inside-avoid overflow-hidden rounded-[18px] border border-line bg-surface-2 text-left shadow-soft transition hover:shadow-lift focus-visible:ring-2 focus-visible:ring-focus"
                aria-label={`${it.media.caption || it.event.title}, ${formatEventDate(it.event, 'short')}`}
              >
                {it.media.type === 'audio' ? (
                  <div className="flex aspect-[2.2/1] w-full flex-col justify-between bg-gradient-to-br from-lilac/50 to-sky/40 p-4">
                    <Music className="size-6 text-navy" />
                    <span>
                      <span className="line-clamp-2 text-sm font-semibold text-navy-900">{it.event.title}</span>
                      {it.media.caption && <span className="line-clamp-1 text-[11px] text-navy/70">{it.media.caption}</span>}
                    </span>
                  </div>
                ) : (
                  <div style={{ aspectRatio: String(Math.max(0.6, Math.min(1.8, ratio))) }} className="w-full">
                    <MediaImage media={it.media} className="h-full w-full" showTypeBadge={false} />
                  </div>
                )}
                {it.media.type === 'video' && (
                  <span className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-night/60 text-cream backdrop-blur">
                    <Play className="size-4" />
                  </span>
                )}
                <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-night/75 to-transparent px-3 pt-8 pb-2.5 text-cream opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  <span className="block truncate text-[13px] font-semibold">{it.event.title}</span>
                  <span className="block text-[11px] text-cream/80">
                    {formatEventDate(it.event, 'short')}
                    {birthDate && ` · ${eventAgeLabel(it.event, birthDate)}`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <EmptyState compact kind="telescope" title="Nada com essa combinação" description="Tente outro tipo de mídia ou menos pessoas." />
      )}
      <div ref={sentinel} className="h-4" aria-hidden />
      {limit < items.length && <p className="py-4 text-center text-xs text-ink-faint">Carregando mais…</p>}
      <p className="py-3 text-center text-xs text-ink-faint">{pluralize(items.length, 'item', 'itens')}</p>

      {open !== null && items[open] && <Lightbox items={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} autoPlay={autoPlay} />}
    </div>
  );
}
