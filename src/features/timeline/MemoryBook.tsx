/**
 * Livro de memórias: capa, sumário, capítulos por idade, virar páginas,
 * tela cheia e impressão (ou PDF pelo diálogo de impressão do navegador).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Expand, Printer, Shrink } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { MediaImage, useMediaSrc } from '@/components/media/Media';
import { StarField, Sparkle } from '@/components/illustrations/Brand';
import { useBirthDate, useCategoryMap, useIsDesktop, useReducedMotion, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { useUI } from '@/stores/ui';
import { ageBands, safeAgeAt, type AgeBand } from '@/lib/age';
import { formatLongDate } from '@/lib/dates';
import { coverMedia, eventAgeLabel, formatEventDate, primaryCategoryOf, sortEvents } from '@/domain/events';
import { pluralize, quoted } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { MemoryEvent } from '@/domain/schema';

type Page =
  { kind: 'cover' } | { kind: 'index' } | { kind: 'chapter'; chapter: Chapter; number: number } | { kind: 'events'; chapter: Chapter; events: MemoryEvent[] } | { kind: 'end' };

interface Chapter {
  id: string;
  label: string;
  title: string;
  events: MemoryEvent[];
  startPage: number;
}

export function buildBook(events: MemoryEvent[], birthDate: string | null): { pages: Page[]; chapters: Chapter[] } {
  const sorted = sortEvents(events, 'asc');
  const chapters: Chapter[] = [];
  const dated = sorted.filter((e) => e.date);
  const undated = sorted.filter((e) => !e.date);
  if (birthDate) {
    const before = dated.filter((e) => e.date! < birthDate);
    if (before.length) chapters.push({ id: 'antes', label: 'Antes de chegar', title: 'A espera pelo pequeno universo', events: before, startPage: 0 });
    const after = dated.filter((e) => e.date! >= birthDate);
    const maxMonths = after.length ? (safeAgeAt(birthDate, after[after.length - 1].date!)?.totalMonths ?? 0) : 0;
    const bands: AgeBand[] = ageBands(maxMonths);
    for (const b of bands) {
      const list = after.filter((e) => {
        const m = safeAgeAt(birthDate, e.date!)?.totalMonths ?? 0;
        return m >= b.fromMonths && m < b.toMonths;
      });
      if (list.length) chapters.push({ id: b.id, label: b.label, title: b.title, events: list, startPage: 0 });
    }
  } else if (dated.length) {
    const years = Array.from(new Set(dated.map((e) => e.date!.slice(0, 4))));
    for (const y of years) chapters.push({ id: y, label: y, title: `Memórias de ${y}`, events: dated.filter((e) => e.date!.startsWith(y)), startPage: 0 });
  }
  if (undated.length) chapters.push({ id: 'sem-data', label: 'Sem data', title: 'Lembranças guardadas fora do calendário', events: undated, startPage: 0 });

  const pages: Page[] = [{ kind: 'cover' }, { kind: 'index' }];
  chapters.forEach((c, i) => {
    c.startPage = pages.length;
    pages.push({ kind: 'chapter', chapter: c, number: i + 1 });
    // Uma memória com foto ocupa a página inteira; sem foto, duas por página.
    let slot: MemoryEvent[] = [];
    for (const e of c.events) {
      if (coverMedia(e)) {
        if (slot.length) pages.push({ kind: 'events', chapter: c, events: slot });
        slot = [];
        pages.push({ kind: 'events', chapter: c, events: [e] });
      } else {
        slot.push(e);
        if (slot.length === 2) {
          pages.push({ kind: 'events', chapter: c, events: slot });
          slot = [];
        }
      }
    }
    if (slot.length) pages.push({ kind: 'events', chapter: c, events: slot });
  });
  pages.push({ kind: 'end' });
  return { pages, chapters };
}

function PaperPage({ children, side, number, className }: { children: ReactNode; side?: 'left' | 'right'; number?: number; className?: string }) {
  return (
    <div
      className={cn(
        'relative flex h-full flex-col overflow-hidden bg-[#fffdf8] text-[#243b53] shadow-[inset_0_0_40px_rgba(36,59,83,0.06)]',
        side === 'left' && 'rounded-l-[18px] border-r border-[#efe7d9]',
        side === 'right' && 'rounded-r-[18px]',
        !side && 'rounded-[18px]',
        className,
      )}
    >
      <div className="paper-grain pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div className="relative flex min-h-0 flex-1 flex-col p-7 sm:p-9">{children}</div>
      {number !== undefined && number > 1 && <span className="relative pb-4 text-center font-display text-xs text-[#8a97a6]">{number}</span>}
    </div>
  );
}

function CoverPage() {
  const profile = useData((s) => s.profile);
  const today = useToday();
  const { src } = useMediaSrc(profile.heroBlobId ? { blobId: profile.heroBlobId, url: null } : null, 'full');
  return (
    <div className="relative flex h-full flex-col items-center justify-center overflow-hidden rounded-[18px] bg-[#17283a] p-8 text-center text-[#faf8f3]">
      <div className="pointer-events-none absolute inset-0 text-[#faf8f3]/40">
        <StarField count={60} />
      </div>
      <Sparkle size={26} className="relative text-[#f2ce78]" />
      <p className="relative mt-4 text-[11px] font-bold tracking-[0.3em] text-[#f2ce78] uppercase">Universo</p>
      <h2 className="relative mt-2 font-display text-[clamp(1.6rem,4vw,2.6rem)] leading-tight">{profile.bookTitle || `O livro de ${profile.displayName}`}</h2>
      {src && (
        <div className="relative mt-6 aspect-square w-[38%] max-w-48 overflow-hidden rounded-full ring-4 ring-[#f2ce78]/70" data-sensitive="media">
          <img src={src} alt="" className="h-full w-full object-cover" />
        </div>
      )}
      {(profile.bookTitle ?? '').toLowerCase() !== 'a história das minhas primeiras vezes' && (
        <p className="relative mt-6 font-display text-lg italic">A história das minhas primeiras vezes</p>
      )}
      {profile.birthDate && (
        <p className="relative mt-2 text-sm text-[#faf8f3]/70" data-sensitive="text">
          {profile.displayName} · desde {formatLongDate(profile.birthDate)}
        </p>
      )}
      <p className="absolute bottom-6 text-[11px] text-[#faf8f3]/50">Edição de {formatLongDate(today)}</p>
    </div>
  );
}

function IndexPage({ chapters, onGo }: { chapters: Chapter[]; onGo?: (page: number) => void }) {
  return (
    <>
      <p className="text-[11px] font-bold tracking-[0.25em] text-[#8a97a6] uppercase">Sumário</p>
      <h2 className="mt-2 font-display text-3xl">Capítulos</h2>
      <ol className="mt-6 space-y-3">
        {chapters.map((c, i) => (
          <li key={c.id}>
            <button type="button" onClick={() => onGo?.(c.startPage)} className="group flex w-full items-baseline gap-3 text-left">
              <span className="font-display text-lg text-[#df9678]">{String(i + 1).padStart(2, '0')}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[17px] group-hover:underline">{c.title}</span>
                <span className="block text-xs text-[#8a97a6]">
                  {c.label} · {pluralize(c.events.length, 'memória', 'memórias')}
                </span>
              </span>
              <span className="text-xs text-[#8a97a6] tabular-nums">{c.startPage + 1}</span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

function ChapterPage({ chapter, number }: { chapter: Chapter; number: number }) {
  const firsts = chapter.events.filter((e) => e.isFirstTime).length;
  return (
    <div className="flex h-full flex-col items-center justify-center text-center">
      <p className="text-[11px] font-bold tracking-[0.3em] text-[#df9678] uppercase">Capítulo {number}</p>
      <h2 className="mt-3 max-w-sm font-display text-[34px] leading-tight">{chapter.title}</h2>
      <p className="mt-3 text-sm text-[#5f6f82]">{chapter.label}</p>
      <div className="mt-8 flex items-center gap-2 text-[#b8a6d9]">
        <span className="h-px w-10 bg-current" />
        <Sparkle size={14} />
        <span className="h-px w-10 bg-current" />
      </div>
      <p className="mt-6 text-sm text-[#5f6f82]">
        {pluralize(chapter.events.length, 'memória', 'memórias')}
        {firsts ? ` · ${pluralize(firsts, 'primeira vez', 'primeiras vezes')}` : ''}
      </p>
    </div>
  );
}

function EventsPage({ events, print }: { events: MemoryEvent[]; print?: boolean }) {
  const birthDate = useBirthDate();
  const cats = useCategoryMap();
  const openEvent = useUI((s) => s.openEvent);
  return (
    <div className={cn('flex h-full flex-col gap-6', events.length === 2 && 'justify-between')}>
      {events.map((e) => {
        const cover = coverMedia(e);
        const cat = primaryCategoryOf(e, cats);
        const text = e.description || e.shortDescription;
        return (
          <article key={e.id} className={cn('print-avoid flex min-h-0 flex-col', cover && 'flex-1')}>
            {cover && <MediaImage media={cover} variant="full" lazy={!print} className="mb-4 min-h-40 w-full flex-1 rounded-xl" showTypeBadge={false} />}
            <p className="text-[10.5px] font-bold tracking-[0.18em] uppercase" style={{ color: cat.colorDeep }}>
              {e.isFirstTime ? 'Primeira vez · ' : ''}
              {cat.label}
            </p>
            <button type="button" onClick={() => openEvent(e.id)} className="text-left">
              <h3 className="mt-1 font-display text-[22px] leading-tight hover:underline">{e.title}</h3>
            </button>
            <p className="mt-1 text-xs text-[#8a97a6]">
              {formatEventDate(e)}
              {birthDate && e.date ? ` · ${eventAgeLabel(e, birthDate)}` : ''}
            </p>
            {text && <p className={cn('mt-3 text-[14px] leading-relaxed text-[#3a4b5e]', !print && (cover ? 'line-clamp-3' : 'line-clamp-6'))}>{text}</p>}
            {e.parentNotes && (
              <blockquote className={cn('mt-3 border-l-2 border-[#f2ce78] pl-3 font-display text-[15px] leading-relaxed text-[#5f6f82] italic', !print && 'line-clamp-4')}>
                {quoted(e.parentNotes)}
              </blockquote>
            )}
          </article>
        );
      })}
    </div>
  );
}

function EndPage() {
  const name = useData((s) => s.profile.displayName);
  return (
    <div className="flex h-full flex-col items-center justify-center text-center">
      <Sparkle size={22} className="text-[#f2ce78]" />
      <p className="mt-4 font-display text-2xl">A história continua…</p>
      <p className="mt-2 max-w-xs text-sm text-[#5f6f82]">Cada novo dia de {name} acrescenta uma estrela a este céu.</p>
    </div>
  );
}

function renderPage(p: Page, chapters: Chapter[], opts: { onGo?: (n: number) => void; print?: boolean }) {
  switch (p.kind) {
    case 'cover':
      return <CoverPage />;
    case 'index':
      return <IndexPage chapters={chapters} onGo={opts.onGo} />;
    case 'chapter':
      return <ChapterPage chapter={p.chapter} number={p.number} />;
    case 'events':
      return <EventsPage events={p.events} print={opts.print} />;
    case 'end':
      return <EndPage />;
  }
}

export default function MemoryBook({ events }: { events: MemoryEvent[] }) {
  const birthDate = useBirthDate();
  const isDesktop = useIsDesktop();
  const reduced = useReducedMotion();
  const { pages, chapters } = useMemo(() => buildBook(events, birthDate), [events, birthDate]);
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [printing, setPrinting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const spread = isDesktop || fullscreen;
  const step = spread ? 2 : 1;

  // Em pares: capa sozinha à direita, depois páginas aos pares (esquerda/direita).
  const spreadStart = (i: number) => (spread ? (i === 0 ? 0 : i % 2 === 1 ? i : i - 1) : i);
  const current = spreadStart(index);

  const go = useCallback(
    (target: number) => {
      const t = Math.max(0, Math.min(pages.length - 1, target));
      setDir(t >= current ? 1 : -1);
      setIndex(t);
    },
    [pages.length, current],
  );
  const next = useCallback(() => go(current === 0 && spread ? 1 : current + step), [go, current, step, spread]);
  const prev = useCallback(() => go(current - step), [go, current, step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [role="dialog"]')) return;
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Impressão: monta todas as páginas num contêiner próprio e chama o diálogo do navegador.
  useEffect(() => {
    if (!printing) return;
    document.body.classList.add('printing-book');
    const done = () => {
      document.body.classList.remove('printing-book');
      setPrinting(false);
    };
    const t = window.setTimeout(() => {
      window.addEventListener('afterprint', done, { once: true });
      window.print();
      // Navegadores que não disparam afterprint
      window.setTimeout(() => document.body.classList.contains('printing-book') && done(), 1500);
    }, 900);
    return () => window.clearTimeout(t);
  }, [printing]);

  const swipe = useRef<number | null>(null);

  if (!events.length) {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        <EmptyState kind="book" title="O livro ainda não tem páginas" description="Nenhuma memória corresponde aos filtros atuais." />
      </div>
    );
  }

  const left = spread ? (current === 0 ? null : pages[current]) : null;
  const right = spread ? (current === 0 ? pages[0] : (pages[current + 1] ?? null)) : pages[current];
  const leftNo = spread && current > 0 ? current + 1 : undefined;
  const rightNo = spread ? (current === 0 ? 1 : current + 2) : current + 1;
  const chapterNow = [...chapters].reverse().find((c) => c.startPage <= current);

  const pageBody = (p: Page | null, no: number | undefined, side?: 'left' | 'right') =>
    p ? (
      p.kind === 'cover' ? (
        <CoverPage />
      ) : (
        <PaperPage side={side} number={no}>
          {renderPage(p, chapters, { onGo: go })}
        </PaperPage>
      )
    ) : (
      <div className={cn('h-full rounded-l-[18px] bg-[#e9e1d2]/70', side === 'left' && 'opacity-60')} />
    );

  return (
    <div className="px-4 sm:px-6 lg:px-10">
      <div className="mb-3 flex flex-wrap items-center gap-2" data-no-print>
        <p className="min-w-0 flex-1 truncate text-sm text-ink-soft">
          {chapterNow ? (
            <>
              <span className="font-semibold text-ink">{chapterNow.title}</span> · {chapterNow.label}
            </>
          ) : (
            'Capa e sumário'
          )}
        </p>
        <Button
          size="sm"
          variant="ghost"
          icon={fullscreen ? <Shrink className="size-4" /> : <Expand className="size-4" />}
          onClick={() => (fullscreen ? void document.exitFullscreen() : void stageRef.current?.requestFullscreen?.())}
        >
          {fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
        </Button>
        <Button size="sm" icon={<Printer className="size-4" />} onClick={() => setPrinting(true)} disabled={printing}>
          {printing ? 'Preparando…' : 'Imprimir / PDF'}
        </Button>
      </div>

      <div
        ref={stageRef}
        className={cn(
          'relative flex flex-col items-center justify-center rounded-[28px] bg-gradient-to-b from-[#e8dfcf] to-[#d9cdb8] p-4 sm:p-8 dark:from-[#1b2536] dark:to-[#111a29]',
          fullscreen && 'h-screen rounded-none',
        )}
      >
        <div
          className="relative touch-pan-y"
          style={{
            aspectRatio: spread ? '1.42 / 1' : '0.71 / 1',
            perspective: 1800,
            // O livro sempre cabe na altura da tela.
            width: spread ? `min(100%, 1100px, calc((100dvh - ${fullscreen ? 120 : 250}px) * 1.42))` : `min(100%, 460px, calc((100dvh - ${fullscreen ? 120 : 230}px) * 0.71))`,
          }}
          onPointerDown={(e) => (swipe.current = e.clientX)}
          onPointerUp={(e) => {
            if (swipe.current === null) return;
            const dx = e.clientX - swipe.current;
            swipe.current = null;
            if (Math.abs(dx) > 50) (dx < 0 ? next : prev)();
          }}
        >
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={current}
              custom={dir}
              initial={reduced ? { opacity: 0 } : { rotateY: dir > 0 ? -28 : 28, opacity: 0, x: dir > 0 ? 40 : -40 }}
              animate={{ rotateY: 0, opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { rotateY: dir > 0 ? 22 : -22, opacity: 0, x: dir > 0 ? -40 : 40 }}
              transition={{ duration: reduced ? 0.15 : 0.5, ease: [0.22, 1, 0.36, 1] }}
              className={cn('absolute inset-0 grid shadow-[0_30px_60px_-20px_rgba(23,40,58,0.45)]', spread ? 'grid-cols-2' : 'grid-cols-1', 'rounded-[18px]')}
              style={{ transformStyle: 'preserve-3d', transformOrigin: dir > 0 ? 'left center' : 'right center' }}
            >
              {spread && <div className="h-full">{pageBody(left, leftNo, 'left')}</div>}
              <div className="h-full">{pageBody(right, rightNo, spread ? 'right' : undefined)}</div>
            </motion.div>
          </AnimatePresence>
          {spread && (
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-8 -translate-x-1/2 bg-gradient-to-r from-transparent via-black/10 to-transparent" aria-hidden />
          )}
        </div>

        <div className="mt-5 flex items-center gap-3" data-no-print>
          <IconButton label="Página anterior" onClick={prev} disabled={current === 0} className="bg-surface shadow-soft">
            <ChevronLeft className="size-5" />
          </IconButton>
          <input
            type="range"
            min={0}
            max={pages.length - 1}
            value={current}
            onChange={(e) => go(Number(e.target.value))}
            aria-label="Ir para a página"
            className="w-40 accent-[#243b53] sm:w-72"
          />
          <span className="min-w-[5.5rem] text-center text-xs font-semibold text-[#5f6f82] tabular-nums dark:text-cream/70">
            {spread && current > 0 ? `${current + 1}–${Math.min(pages.length, current + 2)}` : current + 1} de {pages.length}
          </span>
          <IconButton label="Próxima página" onClick={next} disabled={current + (spread && current > 0 ? 2 : 1) >= pages.length} className="bg-surface shadow-soft">
            <ChevronRight className="size-5" />
          </IconButton>
        </div>
      </div>
      <p className="mt-2 text-xs text-ink-faint" data-no-print>
        Use as setas do teclado ou deslize para virar as páginas. Para salvar em PDF, escolha “Salvar como PDF” no diálogo de impressão.
      </p>

      {printing &&
        createPortal(
          <div className="book-print">
            {pages.map((p, i) => (
              <div key={i} className="print-page" style={{ height: '268mm' }}>
                {p.kind === 'cover' ? (
                  <CoverPage />
                ) : (
                  <PaperPage number={i + 1} className="!rounded-none !shadow-none">
                    {renderPage(p, chapters, { print: true })}
                  </PaperPage>
                )}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
