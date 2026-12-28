import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, useParams } from 'react-router';
import { ChevronLeft, ChevronRight, Download, FileArchive, Pause, Play } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Select } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { buildSlides, SLIDE_H, SLIDE_W } from '@/features/retrospective/Slides';
import { useElementWidth } from '@/features/timeline/useTimeZoom';
import { useActiveEvents, useBirthDate, useCategoryMap, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { toast, useUI } from '@/stores/ui';
import { availablePeriods, buildRetrospective, parsePeriodKey, periodKey, type RetroPeriod } from '@/lib/retrospective';
import { downloadBytes } from '@/services/backup';
import { cn } from '@/lib/cn';

const AUTOPLAY_MS = 6000;
const label = (p: RetroPeriod) => (p.kind === 'ano' ? `Ano de ${p.year}` : `${p.n}º ano de vida`);

async function slideToPng(node: HTMLElement): Promise<Uint8Array> {
  const { toBlob } = await import('html-to-image');
  const blob = await toBlob(node, {
    pixelRatio: 1080 / SLIDE_W,
    width: SLIDE_W,
    height: SLIDE_H,
    cacheBust: false,
    filter: (n) => !(n instanceof HTMLElement && n.dataset.exportIgnore === 'true'),
  });
  if (!blob) throw new Error('Falha ao gerar a imagem.');
  return new Uint8Array(await blob.arrayBuffer());
}

export default function RetrospectivePage() {
  const { year: key } = useParams();
  const navigate = useNavigate();
  const events = useActiveEvents();
  const words = useData((s) => s.words);
  const growth = useData((s) => s.growth);
  const stories = useData((s) => s.stories);
  const people = useData((s) => s.people);
  const profile = useData((s) => s.profile);
  const discreet = useUI((s) => s.discreet);
  const categories = useCategoryMap();
  const birthDate = useBirthDate();
  const today = useToday();
  const name = profile.displayName || 'Vicente';
  const periods = useMemo(() => availablePeriods(events, birthDate, today), [events, birthDate, today]);
  const parsed = parsePeriodKey(key);
  const period = (parsed && periods.find((p) => periodKey(p) === periodKey(parsed))) ?? periods[0] ?? null;
  const retro = useMemo(
    () => (period ? buildRetrospective({ events, words, growth, stories, people, categories }, period, birthDate, name, today) : null),
    [period, events, words, growth, stories, people, categories, birthDate, name, today],
  );
  const slides = useMemo(() => (retro ? buildSlides(retro, name, birthDate) : []), [retro, name, birthDate]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(stageRef);
  const [vh, setVh] = useState(() => window.innerHeight);
  useEffect(() => {
    const on = () => setVh(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const scale = Math.max(0.5, Math.min((width || SLIDE_W) / SLIDE_W, Math.max(360, vh - 300) / SLIDE_H, 1.6));
  const current = Math.min(index, Math.max(0, slides.length - 1));

  useEffect(() => setIndex(0), [period ? periodKey(period) : '']); // eslint-disable-line react-hooks/exhaustive-deps
  const go = useCallback((d: number) => setIndex((i) => Math.max(0, Math.min(slides.length - 1, i + d))), [slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  useEffect(() => {
    if (!playing) return;
    if (current >= slides.length - 1) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => go(1), AUTOPLAY_MS);
    return () => window.clearTimeout(t);
  }, [playing, current, slides.length, go]);

  const swipe = useRef<{ x: number; y: number } | null>(null);
  const fileBase = period ? `retrospectiva-${periodKey(period)}` : 'retrospectiva';

  const exportCurrent = async () => {
    if (!slideRef.current) return;
    flushSync(() => setBusy('png'));
    try {
      const png = await slideToPng(slideRef.current);
      downloadBytes(png, `${fileBase}-${String(current + 1).padStart(2, '0')}-${slides[current].id}.png`, 'image/png');
    } catch {
      toast({ kind: 'error', title: 'Não foi possível exportar a imagem.' });
    } finally {
      setBusy(null);
    }
  };
  const exportAll = async () => {
    flushSync(() => {
      setBusy('zip');
      setPlaying(false);
    });
    const start = current;
    try {
      const { zipSync } = await import('fflate');
      const files: Record<string, Uint8Array> = {};
      for (let i = 0; i < slides.length; i++) {
        flushSync(() => setIndex(i));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        await new Promise((r) => setTimeout(r, 120));
        files[`${String(i + 1).padStart(2, '0')}-${slides[i].id}.png`] = await slideToPng(slideRef.current!);
      }
      downloadBytes(zipSync(files, { level: 0 }), `${fileBase}.zip`, 'application/zip');
      toast({ kind: 'success', title: `${slides.length} imagens exportadas`, description: 'As imagens não têm dados de localização.' });
    } catch {
      toast({ kind: 'error', title: 'Não foi possível exportar as imagens.' });
    } finally {
      setIndex(start);
      setBusy(null);
    }
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Viagens no tempo"
        title="Retrospectiva"
        description="Um resumo em cartões, no formato de stories, montado só com o que foi registrado. Exporte em imagens 1080×1920."
        actions={
          periods.length > 0 && (
            <div className="w-56">
              <Select value={period ? periodKey(period) : ''} onChange={(e) => navigate(`/retrospectiva/${e.target.value}`, { replace: true })} aria-label="Período">
                {periods.map((p) => (
                  <option key={periodKey(p)} value={periodKey(p)}>
                    {label(p)}
                  </option>
                ))}
              </Select>
            </div>
          )
        }
      />
      <div className="px-4 sm:px-6 lg:px-10">
        {!retro || !slides.length ? (
          <EmptyState kind="book" title="Ainda não há o que resumir" description="A retrospectiva aparece quando houver memórias com data." />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="flex flex-col items-center gap-3">
              <div className="flex w-full max-w-[600px] items-center justify-center gap-2 sm:gap-4">
                <Button
                  variant="ghost"
                  aria-label="Cartão anterior"
                  onClick={() => go(-1)}
                  disabled={current === 0}
                  icon={<ChevronLeft className="size-5" />}
                  className="max-sm:hidden"
                />
                <div ref={stageRef} className="min-w-0 flex-1">
                  <div
                    className="relative mx-auto touch-pan-y overflow-hidden rounded-[28px] shadow-lift select-none"
                    style={{ width: SLIDE_W * scale, height: SLIDE_H * scale }}
                    role="group"
                    aria-roledescription="cartão"
                    aria-label={`${current + 1} de ${slides.length}: ${slides[current].label}`}
                    onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
                    onPointerUp={(e) => {
                      const s = swipe.current;
                      swipe.current = null;
                      if (!s) return;
                      const dx = e.clientX - s.x;
                      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) return go(dx < 0 ? 1 : -1);
                      if (Math.abs(dx) < 8) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        go(e.clientX - rect.left < rect.width / 3 ? -1 : 1);
                      }
                    }}
                  >
                    <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: SLIDE_W, height: SLIDE_H }}>
                      <div
                        ref={slideRef}
                        key={slides[current].id}
                        className={busy ? undefined : 'uv-slide-in'}
                        data-exporting={busy ? 'true' : undefined}
                        style={{ width: SLIDE_W, height: SLIDE_H }}
                      >
                        {slides[current].render()}
                      </div>
                    </div>
                    <div className="pointer-events-none absolute inset-x-3 top-3 flex gap-1" aria-hidden>
                      {slides.map((s, i) => (
                        <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
                          <span
                            className={cn('block h-full rounded-full bg-white', i === current && playing && 'uv-progress')}
                            style={{ width: i < current ? '100%' : i === current && !playing ? '100%' : i === current ? undefined : '0%', animationDuration: `${AUTOPLAY_MS}ms` }}
                          />
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  aria-label="Próximo cartão"
                  onClick={() => go(1)}
                  disabled={current === slides.length - 1}
                  icon={<ChevronRight className="size-5" />}
                  className="max-sm:hidden"
                />
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Cartão anterior"
                  onClick={() => go(-1)}
                  disabled={current === 0}
                  icon={<ChevronLeft className="size-4" />}
                  className="sm:hidden"
                />
                <span className="text-[13px] text-ink-faint tabular-nums" aria-live="polite">
                  {current + 1} / {slides.length} · {slides[current].label}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Próximo cartão"
                  onClick={() => go(1)}
                  disabled={current === slides.length - 1}
                  icon={<ChevronRight className="size-4" />}
                  className="sm:hidden"
                />
              </div>
            </div>

            <Card className="h-fit space-y-3 p-4">
              <Button
                className="w-full"
                icon={playing ? <Pause className="size-4" /> : <Play className="size-4" />}
                onClick={() => (current >= slides.length - 1 ? (setIndex(0), setPlaying(true)) : setPlaying(!playing))}
              >
                {playing ? 'Pausar' : 'Reproduzir'}
              </Button>
              <Button className="w-full" variant="secondary" icon={<Download className="size-4" />} onClick={() => void exportCurrent()} disabled={!!busy}>
                {busy === 'png' ? 'Gerando…' : 'Exportar este cartão (PNG)'}
              </Button>
              <Button className="w-full" variant="secondary" icon={<FileArchive className="size-4" />} onClick={() => void exportAll()} disabled={!!busy}>
                {busy === 'zip' ? 'Gerando imagens…' : `Exportar todos (${slides.length} PNG em ZIP)`}
              </Button>
              <ul className="space-y-1 pt-1 text-[13px]" aria-label="Cartões">
                {slides.map((s, i) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setIndex(i)}
                      aria-current={i === current}
                      className="w-full rounded-lg px-2 py-1 text-left text-ink-soft hover:bg-surface-2 hover:text-ink aria-[current=true]:bg-surface-2 aria-[current=true]:font-semibold aria-[current=true]:text-ink"
                    >
                      {String(i + 1).padStart(2, '0')} · {s.label}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="text-[11.5px] leading-snug text-ink-faint">
                As imagens usam só o nome “{name}”, sem nome completo nem data de nascimento, e saem sem metadados de localização. Use as setas do teclado, toque nas laterais ou
                deslize para navegar.
                {discreet && ' Modo discreto ativo: as fotos sairão desfocadas.'}
              </p>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
