/**
 * Constelação: cada memória é uma estrela; cada categoria, uma constelação.
 * Renderização em canvas (leve no celular), zoom/pinça com d3-zoom e
 * animação da formação do céu ao longo do tempo.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { quadtree, select, zoom as d3zoom, zoomIdentity, type ZoomTransform } from 'd3';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { useBirthDate, useCategories, useReducedMotion, useToday } from '@/hooks/useAppData';
import { useUI } from '@/stores/ui';
import { formatShortDate, isoToTime, isValidISODate, timeToISO, DAY_IN_MS } from '@/lib/dates';
import { safeAgeAt, formatAgeLabel } from '@/lib/age';
import { eventAgeLabel, formatEventDate, importanceWeight, sortEvents } from '@/domain/events';
import { hashString, seededRandom } from '@/lib/random';
import { pluralize } from '@/lib/text';
import type { Category, MemoryEvent } from '@/domain/schema';

interface Star {
  e: MemoryEvent;
  x: number;
  y: number;
  r: number;
  time: number;
  color: string;
  cat: string;
  phase: number;
}

const WORLD = 1000;
const WORLD_H = 640;

export function layoutConstellations(events: MemoryEvent[], categories: Category[]): { stars: Star[]; centers: Array<{ cat: Category; x: number; y: number; count: number }> } {
  const dated = sortEvents(
    events.filter((e) => e.date && isValidISODate(e.date)),
    'asc',
  );
  const used = categories.filter((c) => dated.some((e) => (e.primaryCategory ?? e.categories[0]) === c.id));
  const n = Math.max(1, used.length);
  // Duas elipses concêntricas: as constelações ficam afastadas e legíveis.
  const outer = Math.ceil(n * 0.6);
  const centers = used.map((cat, i) => {
    const inOuter = i < outer;
    const idx = inOuter ? i : i - outer;
    const count = inOuter ? outer : Math.max(1, n - outer);
    const angle = (idx / count) * Math.PI * 2 - Math.PI / 2 + (inOuter ? 0 : Math.PI / count);
    const rx = inOuter ? 0.4 : 0.19;
    const ry = inOuter ? 0.37 : 0.17;
    return { cat, x: WORLD / 2 + Math.cos(angle) * WORLD * rx, y: WORLD_H / 2 + Math.sin(angle) * WORLD_H * ry * 1.05, count: 0 };
  });
  const byCat = new Map(centers.map((c) => [c.cat.id, c]));
  const stars: Star[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (const e of dated) {
    const center = byCat.get(e.primaryCategory ?? e.categories[0] ?? '') ?? centers[0];
    if (!center) continue;
    const k = center.count++;
    const rand = seededRandom(hashString(e.id));
    const radius = 8 + Math.sqrt(k) * 10 + rand() * 4;
    const angle = k * golden + (hashString(center.cat.id) % 7);
    stars.push({
      e,
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
      r: 1.6 + importanceWeight(e) * 0.75 + (e.isFirstTime ? 1.2 : 0),
      time: isoToTime(e.date!),
      color: center.cat.color,
      cat: center.cat.id,
      phase: rand() * Math.PI * 2,
    });
  }
  return { stars, centers };
}

export default function ConstellationView({ events }: { events: MemoryEvent[] }) {
  const categories = useCategories();
  const birthDate = useBirthDate();
  const today = useToday();
  const reduced = useReducedMotion();
  const openEvent = useUI((s) => s.openEvent);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);
  const [hover, setHover] = useState<Star | null>(null);
  const { stars, centers } = useMemo(() => layoutConstellations(events, categories), [events, categories]);
  const t0 = stars.length ? Math.min(stars[0].time, birthDate ? isoToTime(birthDate) : Infinity) : 0;
  const t1 = Math.max(isoToTime(today), stars.length ? stars[stars.length - 1].time : 0);
  const [time, setTime] = useState(t1);
  const [playing, setPlaying] = useState(false);
  const zoomRef = useRef<ReturnType<typeof d3zoom<HTMLCanvasElement, unknown>> | null>(null);
  const tree = useMemo(
    () =>
      quadtree<Star>()
        .x((s) => s.x)
        .y((s) => s.y)
        .addAll(stars),
    [stars],
  );

  useEffect(() => setTime(t1), [t1]);

  // Tamanho responsivo
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      setSize({ w, h: Math.round(Math.min(640, Math.max(420, w * 0.56))) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Escala base: o "mundo" 1000×1000 cabe na área visível
  const fit = useMemo(() => {
    const k = Math.min(size.w / WORLD, (size.h - 40) / WORLD_H);
    return { k, x: (size.w - WORLD * k) / 2, y: (size.h - 40 - WORLD_H * k) / 2 };
  }, [size]);
  const toScreen = useCallback((x: number, y: number) => transform.apply([fit.x + x * fit.k, fit.y + y * fit.k]) as [number, number], [transform, fit]);
  const toWorld = useCallback(
    (px: number, py: number) => {
      const [sx, sy] = transform.invert([px, py]);
      return [(sx - fit.x) / fit.k, (sy - fit.y) / fit.k] as [number, number];
    },
    [transform, fit],
  );

  // Zoom e arraste
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !size.w) return;
    const behavior = d3zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.7, 12])
      .on('zoom', (ev: { transform: ZoomTransform }) => setTransform(ev.transform));
    zoomRef.current = behavior;
    select(el).call(behavior).on('dblclick.zoom', null);
    return () => {
      select(el).on('.zoom', null);
    };
  }, [size.w]);

  // Animação da formação
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const duration = 14000;
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      setTime((t) => {
        const next = t + ((t1 - t0) * dt) / duration;
        if (next >= t1) {
          setPlaying(false);
          return t1;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, t0, t1]);

  // Brilho suave (desligado com movimento reduzido)
  const [tick, setTick] = useState(0);
  useEffect(() => {
    // Com muitas estrelas o brilho animado é desligado para poupar bateria.
    if (reduced || playing || stars.length > 2500) return;
    const id = window.setInterval(() => setTick((v) => v + 1), 120);
    return () => window.clearInterval(id);
  }, [reduced, playing, stars.length]);

  // Desenho
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size.w * dpr;
    canvas.height = size.h * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const grd = ctx.createRadialGradient(size.w / 2, size.h / 2, 10, size.w / 2, size.h / 2, Math.max(size.w, size.h) * 0.7);
    grd.addColorStop(0, '#1c2a44');
    grd.addColorStop(1, '#0b1220');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, size.w, size.h);

    // poeira estelar de fundo (determinística)
    const rand = seededRandom(7);
    ctx.fillStyle = 'rgba(250,248,243,0.35)';
    for (let i = 0; i < 160; i++) {
      const [x, y] = toScreen(rand() * WORLD * 1.4 - WORLD * 0.2, rand() * WORLD_H * 1.4 - WORLD_H * 0.2);
      ctx.fillRect(x, y, 1, 1);
    }

    const scale = fit.k * transform.k;
    const visibleStars = stars.filter((s) => s.time <= time);
    // linhas das constelações (ordem cronológica por categoria)
    const lastByCat = new Map<string, Star>();
    ctx.lineWidth = Math.max(0.6, Math.min(1.4, scale * 1.2));
    for (const s of visibleStars) {
      const prev = lastByCat.get(s.cat);
      if (prev) {
        const [ax, ay] = toScreen(prev.x, prev.y);
        const [bx, by] = toScreen(s.x, s.y);
        ctx.strokeStyle = `${s.color}55`;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      lastByCat.set(s.cat, s);
    }
    // estrelas
    for (const s of visibleStars) {
      const [x, y] = toScreen(s.x, s.y);
      if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) continue;
      const fresh = playing ? Math.min(1, (time - s.time) / ((t1 - t0) * 0.04 + DAY_IN_MS)) : 1;
      const twinkle = reduced ? 1 : 0.82 + 0.18 * Math.sin(tick * 0.35 + s.phase);
      const r = s.r * Math.max(0.55, Math.min(2.4, Math.sqrt(scale * 1.3))) * (0.4 + 0.6 * fresh);
      if (s.e.isFirstTime || s === hover) {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4.5);
        glow.addColorStop(0, s === hover ? 'rgba(242,206,120,0.75)' : 'rgba(242,206,120,0.28)');
        glow.addColorStop(1, 'rgba(242,206,120,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, r * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = fresh * twinkle;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      if (s.e.isFirstTime) {
        ctx.strokeStyle = 'rgba(255,240,200,0.8)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x - r * 2.4, y);
        ctx.lineTo(x + r * 2.4, y);
        ctx.moveTo(x, y - r * 2.4);
        ctx.lineTo(x, y + r * 2.4);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // rótulos das constelações (nome curto quando o céu está pequeno)
    ctx.textAlign = 'center';
    const compact = scale < 0.6;
    const titleFont = `600 ${Math.round(Math.max(10, Math.min(14, 11 * Math.sqrt(transform.k))))}px Manrope Variable, system-ui, sans-serif`;
    for (const c of centers) {
      if (!visibleStars.some((s) => s.cat === c.cat.id)) continue;
      const [x, y] = toScreen(c.x, c.y - 24 - Math.sqrt(c.count) * 10);
      const full = c.cat.constellation ?? c.cat.label;
      ctx.font = titleFont;
      ctx.fillStyle = 'rgba(250,248,243,0.75)';
      ctx.fillText(compact ? full.replace(/^Constelação d[aoe]s? /i, '') : full, x, y);
      if (!compact) {
        ctx.fillStyle = 'rgba(250,248,243,0.42)';
        ctx.font = '500 10px Manrope Variable, system-ui, sans-serif';
        ctx.fillText(c.cat.label, x, y + 13);
      }
    }
  }, [size, stars, centers, time, transform, fit, toScreen, hover, tick, reduced, playing, t0, t1]);

  const findStar = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const [wx, wy] = toWorld(clientX - rect.left, clientY - rect.top);
    const radius = 14 / (fit.k * transform.k);
    const s = tree.find(wx, wy, radius);
    return s && s.time <= time ? s : null;
  };

  const shown = stars.filter((s) => s.time <= time).length;

  if (!stars.length) {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        <EmptyState kind="planet" title="O céu está vazio" description="Nenhuma memória datada corresponde aos filtros." />
      </div>
    );
  }

  const hoverPos = hover ? toScreen(hover.x, hover.y) : null;
  return (
    <div className="px-4 sm:px-6 lg:px-10">
      <div ref={wrapRef} className="relative overflow-hidden rounded-[28px] border border-navy-900 shadow-lift">
        <canvas
          ref={canvasRef}
          style={{ width: size.w, height: size.h, display: 'block' }}
          className="cursor-grab touch-none active:cursor-grabbing"
          role="img"
          aria-label={`Constelação com ${shown} memórias. Toque em uma estrela para abrir.`}
          onPointerMove={(e) => setHover(findStar(e.clientX, e.clientY))}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const s = findStar(e.clientX, e.clientY);
            if (s) openEvent(s.e.id);
          }}
        />
        {hover && hoverPos && (
          <div
            className="pointer-events-none absolute z-10 w-60 -translate-x-1/2 rounded-2xl border border-white/10 bg-night/90 p-3 text-cream shadow-lift backdrop-blur"
            style={{ left: Math.min(size.w - 130, Math.max(130, hoverPos[0])), top: Math.max(8, hoverPos[1] - 96) }}
          >
            <p className="text-[13px] font-semibold">{hover.e.title}</p>
            <p className="text-[11px] text-cream/70">
              {formatEventDate(hover.e, 'short')}
              {birthDate && ` · ${eventAgeLabel(hover.e, birthDate)}`}
            </p>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-3 bg-gradient-to-t from-night/90 to-transparent px-4 pt-8 pb-3 text-cream">
          <IconButton
            label={playing ? 'Pausar formação' : 'Ver o céu se formar'}
            onClick={() => {
              if (!playing && time >= t1) setTime(t0);
              setPlaying((p) => !p);
            }}
            className="bg-cream/15 text-cream hover:bg-cream/25"
          >
            {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
          </IconButton>
          <input
            type="range"
            min={t0}
            max={t1}
            step={DAY_IN_MS}
            value={time}
            onChange={(e) => {
              setPlaying(false);
              setTime(Number(e.target.value));
            }}
            aria-label="Momento do céu"
            aria-valuetext={formatShortDate(timeToISO(time))}
            className="min-w-[10rem] flex-1 accent-honey"
          />
          <span className="text-xs font-semibold tabular-nums">
            {formatShortDate(timeToISO(time))}
            {birthDate &&
              (() => {
                const a = safeAgeAt(birthDate, timeToISO(time));
                return a ? ` · ${formatAgeLabel(a)}` : '';
              })()}
          </span>
          <span className="text-xs text-cream/70">{pluralize(shown, 'estrela', 'estrelas')}</span>
          <Button
            size="sm"
            variant="ghost"
            className="text-cream hover:bg-cream/15"
            icon={<RotateCcw className="size-3.5" />}
            onClick={() => {
              if (canvasRef.current && zoomRef.current) select(canvasRef.current).call(zoomRef.current.transform, zoomIdentity);
            }}
          >
            Recentralizar
          </Button>
        </div>
      </div>
      <p className="mt-2 text-xs text-ink-faint">
        Cada estrela é uma memória; o brilho dourado marca primeiras vezes e o tamanho, a importância afetiva. As linhas ligam as memórias de cada categoria em ordem cronológica.
      </p>
    </div>
  );
}
