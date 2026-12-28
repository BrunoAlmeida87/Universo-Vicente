/**
 * Zoom e arraste de um eixo de tempo horizontal com d3-zoom
 * (roda do mouse, arrastar, pinça no celular e teclado).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { select, zoom as d3zoom, zoomIdentity, zoomTransform, scaleUtc, type ZoomBehavior, type ZoomTransform } from 'd3';
import { DAY_IN_MS } from '@/lib/dates';

export interface TimeZoomOptions {
  domain: [number, number];
  width: number;
  /** Menor janela visível, em dias. */
  minDays?: number;
  /** Roda do mouse aproxima sem modificador (true) ou só com Ctrl/⌘ (false). */
  wheelZoom?: boolean;
  /** Ignora o gesto de arrastar quando a tecla Shift está pressionada (para seleção). */
  shiftSelects?: boolean;
  reducedMotion?: boolean;
  /** Permite arrastar para deslocar (desligado durante a seleção de intervalo). */
  dragEnabled?: boolean;
  /** Deslocamento (px) do início do eixo dentro do elemento (ex.: coluna de rótulos). */
  offset?: number;
}

export function useTimeZoom(
  ref: RefObject<HTMLElement | null>,
  { domain, width, minDays = 4, wheelZoom = true, shiftSelects = false, reducedMotion = false, dragEnabled = true, offset = 0 }: TimeZoomOptions,
) {
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);
  const zoomRef = useRef<ZoomBehavior<HTMLElement, unknown> | null>(null);
  const [d0, d1] = domain;
  // Escala no sistema de coordenadas do elemento (inclui o deslocamento), usada pelo d3-zoom.
  const base = useMemo(
    () =>
      scaleUtc()
        .domain([d0, d1])
        .range([offset, offset + Math.max(1, width)]),
    [d0, d1, width, offset],
  );
  const maxK = Math.max(1, (d1 - d0) / (minDays * DAY_IN_MS));

  useEffect(() => {
    const el = ref.current;
    if (!el || width <= 0) return;
    const behavior = d3zoom<HTMLElement, unknown>()
      .scaleExtent([0.6, maxK])
      .translateExtent([
        [offset - width * 0.4, 0],
        [offset + width * 1.4, 0],
      ])
      .extent([
        [offset, 0],
        [offset + width, 1],
      ])
      .filter((event: Event) => {
        const e = event as MouseEvent & WheelEvent & TouchEvent;
        if (e.type === 'wheel') {
          const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey;
          if (horizontal && !(e.ctrlKey || e.metaKey)) return false;
          return wheelZoom || e.ctrlKey || e.metaKey;
        }
        const target = e.target as Element | null;
        if (target?.closest?.('[data-no-zoom]')) return false;
        if ((e.type === 'mousedown' || e.type === 'touchstart') && !dragEnabled && (e.type === 'mousedown' || (e as TouchEvent).touches?.length < 2)) return false;
        if (e.type === 'mousedown' && shiftSelects && e.shiftKey) return false;
        if (e.type === 'dblclick') return false;
        return !e.button;
      })
      .wheelDelta((event: WheelEvent) => -event.deltaY * (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002) * (event.ctrlKey ? 5 : 1))
      .on('zoom', (event: { transform: ZoomTransform }) => setTransform(event.transform));
    zoomRef.current = behavior;
    const sel = select(el);
    sel.call(behavior);
    // Rolagem horizontal do trackpad (ou Shift + roda) desloca a linha do tempo sem aproximar.
    const onWheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      behavior.translateBy(sel, -dx / zoomTransform(el).k, 0);
    };
    el.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => {
      el.removeEventListener('wheel', onWheel, { capture: true });
      sel.on('.zoom', null);
    };
  }, [ref, width, maxK, wheelZoom, shiftSelects, dragEnabled, offset]);

  // Escalas devolvidas no sistema local do eixo (0 … width).
  const scale = useMemo(() => transform.rescaleX(base).range([0, Math.max(1, width)]), [transform, base, width]);
  const baseLocal = useMemo(() => base.copy().range([0, Math.max(1, width)]), [base, width]);

  const apply = useCallback(
    (t: ZoomTransform, animate = true) => {
      const el = ref.current;
      const behavior = zoomRef.current;
      if (!el || !behavior) return;
      const sel = select(el);
      if (animate && !reducedMotion) sel.transition().duration(450).call(behavior.transform, t);
      else sel.call(behavior.transform, t);
    },
    [ref, reducedMotion],
  );

  const zoomToRange = useCallback(
    (from: number, to: number, animate = true) => {
      if (width <= 0) return;
      const span = Math.max(to - from, DAY_IN_MS);
      const k = Math.min(maxK, Math.max(0.6, (d1 - d0) / span));
      const x0 = base(from);
      apply(zoomIdentity.translate(offset - x0 * k, 0).scale(k), animate);
    },
    [apply, base, d0, d1, maxK, width, offset],
  );

  const centerOn = useCallback(
    (time: number, spanDays?: number) => {
      const visible = scale.domain();
      const span = spanDays ? spanDays * DAY_IN_MS : visible[1].getTime() - visible[0].getTime();
      zoomToRange(time - span / 2, time + span / 2);
    },
    [scale, zoomToRange],
  );

  const zoomBy = useCallback(
    (factor: number) => {
      const el = ref.current;
      const behavior = zoomRef.current;
      if (!el || !behavior) return;
      const sel = select(el);
      if (reducedMotion) sel.call(behavior.scaleBy, factor);
      else sel.transition().duration(250).call(behavior.scaleBy, factor);
    },
    [ref, reducedMotion],
  );

  const panBy = useCallback(
    (px: number) => {
      const el = ref.current;
      const behavior = zoomRef.current;
      if (!el || !behavior) return;
      select(el).call(behavior.translateBy, px / transform.k, 0);
    },
    [ref, transform.k],
  );

  const [v0, v1] = scale.domain().map((d) => d.getTime());
  return { scale, base: baseLocal, transform, zoomToRange, centerOn, zoomBy, panBy, visible: [v0, v1] as [number, number], spanDays: (v1 - v0) / DAY_IN_MS };
}

/** Mede a largura de um elemento (ResizeObserver). */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.round(entry.contentRect.width)));
    ro.observe(el);
    setW(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, [ref]);
  return w;
}
