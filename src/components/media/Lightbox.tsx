import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Pause, Play, X, ExternalLink } from 'lucide-react';
import type { MediaRef, MemoryEvent } from '@/domain/schema';
import { MediaView } from './Media';
import { eventAgeLabel, formatEventDate } from '@/domain/events';
import { useBirthDate } from '@/hooks/useAppData';
import { useUI } from '@/stores/ui';

export interface LightboxItem {
  media: MediaRef;
  event: MemoryEvent;
}

/** Visualização em tela cheia com teclado, gestos e apresentação de slides. */
export function Lightbox({
  items,
  index,
  onClose,
  onIndex,
  autoPlay = false,
}: {
  items: LightboxItem[];
  index: number;
  onClose: () => void;
  onIndex: (i: number) => void;
  autoPlay?: boolean;
}) {
  const [playing, setPlaying] = useState(autoPlay);
  const [direction, setDirection] = useState(0);
  const birthDate = useBirthDate();
  const openEvent = useUI((s) => s.openEvent);
  const item = items[index];
  const go = useCallback(
    (delta: number) => {
      if (!items.length) return;
      setDirection(delta);
      onIndex((index + delta + items.length) % items.length);
    },
    [index, items.length, onIndex],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') onClose();
      else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [go, onClose]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => go(1), item?.media.type === 'video' ? 7000 : 4500);
    return () => window.clearTimeout(id);
  }, [playing, index, go, item]);

  if (!item) return null;
  const age = eventAgeLabel(item.event, birthDate);
  return createPortal(
    <div className="fixed inset-0 z-[120] flex flex-col bg-[#070c16]/96 text-cream" role="dialog" aria-modal="true" aria-label="Visualização em tela cheia">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="text-sm text-cream/70 tabular-nums">
          {index + 1} / {items.length}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold hover:bg-white/10"
            aria-pressed={playing}
          >
            {playing ? <Pause className="size-4" /> : <Play className="size-4" />} {playing ? 'Pausar' : 'Apresentação'}
          </button>
          <button type="button" onClick={onClose} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-white/10" aria-label="Fechar">
            <X className="size-5" />
          </button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2 sm:px-16">
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={item.media.id}
            custom={direction}
            initial={{ opacity: 0, x: direction * 80 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -80 }}
            transition={{ duration: 0.35 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.4}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80) go(1);
              else if (info.offset.x > 80) go(-1);
            }}
            className="flex h-full w-full items-center justify-center"
          >
            <MediaView media={item.media} className="max-h-[72dvh] rounded-xl" />
          </motion.div>
        </AnimatePresence>
        {items.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              className="absolute left-2 hidden size-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:flex"
              aria-label="Anterior"
            >
              <ChevronLeft className="size-6" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="absolute right-2 hidden size-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:flex"
              aria-label="Próxima"
            >
              <ChevronRight className="size-6" />
            </button>
          </>
        )}
      </div>
      <div className="mx-auto w-full max-w-3xl px-5 pt-3 pb-6 safe-bottom">
        <p className="font-display text-xl">{item.event.title}</p>
        <p className="mt-1 text-sm text-cream/70">
          {formatEventDate(item.event)}
          {age && ` · ${age}`}
          {item.media.caption && ` · ${item.media.caption}`}
        </p>
        <button
          type="button"
          onClick={() => {
            onClose();
            openEvent(item.event.id);
          }}
          className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-honey underline-offset-2 hover:underline"
        >
          Ver acontecimento <ExternalLink className="size-3.5" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
