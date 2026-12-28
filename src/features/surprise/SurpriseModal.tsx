import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Dices, ExternalLink, X } from 'lucide-react';
import { useUI } from '@/stores/ui';
import { useActiveEvents, useBirthDate, useCategoryMap } from '@/hooks/useAppData';
import { weightedPick } from '@/lib/random';
import { coverMedia, eventAgeLabel, formatEventDate, importanceWeight, primaryCategoryOf } from '@/domain/events';
import { MediaImage } from '@/components/media/Media';
import { CategoryBadge, FirstTimeSeal } from '@/components/events/EventCard';
import { Sparkle } from '@/components/illustrations/Brand';
import { Button, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import type { MemoryEvent } from '@/domain/schema';

type Mode = 'todas' | 'favoritas' | 'primeiras';

/** Memória surpresa: sorteia um acontecimento com uma revelação animada. */
export function SurpriseModal() {
  const open = useUI((s) => s.surpriseOpen);
  const setOpen = useUI((s) => s.setSurpriseOpen);
  const openEvent = useUI((s) => s.openEvent);
  const events = useActiveEvents();
  const cats = useCategoryMap();
  const birthDate = useBirthDate();
  const [mode, setMode] = useState<Mode>('todas');
  const [pick, setPick] = useState<MemoryEvent | null>(null);
  const [round, setRound] = useState(0);

  const pool = useMemo(() => events.filter((e) => (mode === 'favoritas' ? e.isFavorite : mode === 'primeiras' ? e.isFirstTime : true)), [events, mode]);

  const draw = () => {
    const choice = weightedPick(
      pool.filter((e) => e.id !== pick?.id || pool.length === 1),
      (e) => importanceWeight(e) + (e.isFavorite ? 2 : 0) + (e.media.length ? 1 : 0),
    );
    setPick(choice ?? null);
    setRound((r) => r + 1);
  };

  useEffect(() => {
    if (open) draw();
    else setPick(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const cat = pick ? primaryCategoryOf(pick, cats) : null;
  const cover = pick ? coverMedia(pick) : null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 night-sky"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Memória surpresa"
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden text-cream/80">
            {Array.from({ length: 36 }).map((_, i) => (
              <motion.span
                key={`${round}-${i}`}
                className="absolute"
                style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%` }}
                initial={{ opacity: 0, scale: 0.2, x: 0, y: 0 }}
                animate={{ opacity: [0, 1, 0.4], scale: [0.2, 1.2, 0.8], x: [`${((i % 7) - 3) * 30}px`, '0px'], y: [`${((i % 5) - 2) * 30}px`, '0px'] }}
                transition={{ duration: 1.4, delay: (i % 10) * 0.04 }}
              >
                <Sparkle size={6 + (i % 4) * 3} />
              </motion.span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-cream hover:bg-white/20"
            aria-label="Fechar"
          >
            <X className="size-5" />
          </button>
          <div className="relative flex w-full max-w-md flex-col items-center gap-5">
            <p className="text-[12px] font-bold tracking-[0.2em] text-honey uppercase">Memória surpresa</p>
            <Segmented
              value={mode}
              onChange={setMode}
              ariaLabel="Sortear entre"
              className="border-white/15 bg-white/10 [&_[aria-checked=false]]:text-cream/70"
              options={[
                { value: 'todas', label: 'Todas' },
                { value: 'favoritas', label: 'Favoritas' },
                { value: 'primeiras', label: 'Primeiras vezes' },
              ]}
            />
            <AnimatePresence mode="wait">
              {pick && cat ? (
                <motion.article
                  key={`${pick.id}-${round}`}
                  initial={{ rotateY: 90, opacity: 0, scale: 0.9 }}
                  animate={{ rotateY: 0, opacity: 1, scale: 1 }}
                  exit={{ rotateY: -90, opacity: 0, scale: 0.9 }}
                  transition={{ type: 'spring', damping: 18, stiffness: 140 }}
                  style={{ transformPerspective: 1200 }}
                  className="w-full overflow-hidden rounded-[30px] bg-paper text-navy shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]"
                >
                  {cover ? (
                    <MediaImage media={cover} variant="full" className="aspect-[4/3] w-full" lazy={false} />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center" style={{ background: `radial-gradient(circle at 30% 30%, ${cat.color}, ${cat.color}55)` }}>
                      <Sparkle size={64} className="text-white/80" />
                    </div>
                  )}
                  <div className="p-6">
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      <CategoryBadge category={cat} size="sm" />
                      {pick.isFirstTime && <FirstTimeSeal />}
                    </div>
                    <h2 className="font-display text-2xl leading-tight">{pick.title}</h2>
                    <p className="mt-1 text-sm text-navy/70">
                      {formatEventDate(pick)}
                      {eventAgeLabel(pick, birthDate) && ` · ${eventAgeLabel(pick, birthDate)}`}
                    </p>
                    {pick.shortDescription && <p className="mt-3 text-[15px] leading-relaxed text-navy/85">{pick.shortDescription}</p>}
                    {pick.parentNotes && <p className="mt-3 border-l-2 border-honey pl-3 font-display text-[15px] italic">“{pick.parentNotes}”</p>}
                  </div>
                </motion.article>
              ) : (
                <div className="w-full rounded-[30px] bg-paper p-6">
                  <EmptyState kind="telescope" title="Nenhuma memória para sortear" description="Registre memórias (ou mude o tipo de sorteio) para receber surpresas." compact />
                </div>
              )}
            </AnimatePresence>
            <div className="flex gap-2">
              <Button variant="gold" size="lg" icon={<Dices className="size-5" />} onClick={draw} disabled={!pool.length}>
                Sortear outra
              </Button>
              {pick && (
                <Button
                  variant="secondary"
                  size="lg"
                  icon={<ExternalLink className="size-4" />}
                  onClick={() => {
                    setOpen(false);
                    openEvent(pick.id);
                  }}
                >
                  Abrir
                </Button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
