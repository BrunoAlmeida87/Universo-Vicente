/**
 * Mapa de memórias com Leaflet. Sem consentimento, o fundo é um contorno dos
 * países embutido no aplicativo (Natural Earth via world-atlas) e nenhuma
 * conexão externa é feita. Com consentimento, usa blocos do OpenStreetMap.
 */
import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { buildClusterIndex, fixAntimeridian, placesBounds, type Place } from './places';

export interface MemoryMapProps {
  places: Place[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  useTiles: boolean;
  dark: boolean;
  /** Muda para pedir que o mapa enquadre um lugar. */
  focus: { id: string; nonce: number } | null;
}

const OFFLINE_MAX_ZOOM = 11;
const TILE_MAX_ZOOM = 18;

let outlineCache: Promise<GeoJSON.FeatureCollection> | null = null;
function loadOutline() {
  outlineCache ??= import('world-atlas/countries-50m.json').then((m) => {
    const topo = (m.default ?? m) as unknown as Topology<{ countries: GeometryCollection }>;
    return fixAntimeridian(feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection);
  });
  return outlineCache;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export default function MemoryMap({ places, selectedId, onSelect, useTiles, dark, focus }: MemoryMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseRef = useRef<L.Layer | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const fittedRef = useRef(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const index = useMemo(() => buildClusterIndex(places), [places]);
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  // Cria o mapa uma única vez.
  useEffect(() => {
    if (!el.current) return;
    const map = L.map(el.current, {
      center: [-15, -50],
      zoom: 3,
      minZoom: 2,
      worldCopyJump: false,
      maxBounds: [
        [-85, -200],
        [85, 200],
      ],
      zoomControl: true,
      attributionControl: true,
      keyboard: true,
    });
    map.attributionControl.setPrefix(false);
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    fittedRef.current = false;
    const ro = new ResizeObserver(() => {
      map.invalidateSize();
      fitRef.current();
    });
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Camada de fundo: contorno offline ou blocos do OpenStreetMap (só com consentimento).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let cancelled = false;
    if (baseRef.current) {
      map.removeLayer(baseRef.current);
      baseRef.current = null;
    }
    if (useTiles) {
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: TILE_MAX_ZOOM,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
        referrerPolicy: 'strict-origin-when-cross-origin',
        className: dark ? 'uv-tiles-dark' : '',
      });
      tiles.addTo(map);
      baseRef.current = tiles;
      map.setMaxZoom(TILE_MAX_ZOOM);
    } else {
      map.setMaxZoom(OFFLINE_MAX_ZOOM);
      void loadOutline().then((geo) => {
        if (cancelled || !mapRef.current) return;
        const layer = L.geoJSON(geo, {
          interactive: false,
          style: {
            color: dark ? '#33496a' : '#d6cebe',
            weight: 0.8,
            fillColor: dark ? '#1a2a42' : '#f4f0e7',
            fillOpacity: 1,
          },
          attribution: 'Contorno: Natural Earth',
        });
        layer.addTo(map);
        layer.bringToBack();
        baseRef.current = layer;
      });
    }
    return () => {
      cancelled = true;
    };
  }, [useTiles, dark]);

  // Marcadores e agrupamentos, recalculados a cada movimento.
  useEffect(() => {
    const map = mapRef.current;
    const group = markersRef.current;
    if (!map || !group) return;
    const render = () => {
      group.clearLayers();
      const b = map.getBounds();
      const bbox: [number, number, number, number] = [Math.max(-180, b.getWest()), Math.max(-85, b.getSouth()), Math.min(180, b.getEast()), Math.min(85, b.getNorth())];
      const zoom = Math.round(map.getZoom());
      for (const c of index.getClusters(bbox, zoom)) {
        const [lon, lat] = c.geometry.coordinates;
        const props = c.properties as { cluster?: boolean; cluster_id?: number; point_count?: number; count: number; placeId?: string };
        if (props.cluster) {
          const count = props.count;
          const size = Math.round(Math.min(64, 32 + Math.sqrt(count) * 5));
          const marker = L.marker([lat, lon], {
            icon: L.divIcon({
              className: 'uv-cluster',
              html: `<span style="width:${size}px;height:${size}px">${count}</span>`,
              iconSize: [size, size],
            }),
            keyboard: true,
            title: `${count} memórias em ${props.point_count} lugares — aproximar`,
            alt: `${count} memórias em ${props.point_count} lugares`,
          });
          marker.on('click', () => {
            const z = Math.min(index.getClusterExpansionZoom(props.cluster_id!), map.getMaxZoom());
            map.flyTo([lat, lon], z, { duration: 0.5 });
          });
          group.addLayer(marker);
        } else {
          const place = byId.get(props.placeId!);
          if (!place) continue;
          const selected = place.id === selectedId;
          const marker = L.marker([lat, lon], {
            icon: L.divIcon({
              className: `uv-pin${selected ? ' is-selected' : ''}`,
              html: `<span><b>${place.events.length}</b></span>`,
              iconSize: [30, 38],
              iconAnchor: [15, 36],
            }),
            keyboard: true,
            title: `${place.name} — ${place.events.length} ${place.events.length === 1 ? 'memória' : 'memórias'}`,
            alt: place.name,
            zIndexOffset: selected ? 1000 : 0,
          });
          marker.bindTooltip(escapeHtml(place.name), { direction: 'top', offset: [0, -34], className: 'uv-map-tip' });
          marker.on('click', () => onSelectRef.current(place.id));
          group.addLayer(marker);
        }
      }
    };
    render();
    map.on('moveend zoomend', render);
    return () => {
      map.off('moveend zoomend', render);
    };
  }, [index, byId, selectedId]);

  // Enquadra os lugares na primeira carga, assim que o contêiner tiver tamanho.
  const fitRef = useRef(() => {});
  fitRef.current = () => {
    const map = mapRef.current;
    if (!map || fittedRef.current) return;
    const size = map.getSize();
    const b = placesBounds(places);
    if (!b || size.x < 50 || size.y < 50) return;
    fittedRef.current = true;
    map.fitBounds(b, { padding: [56, 56], maxZoom: 12, animate: false });
  };
  useEffect(() => {
    fitRef.current();
  }, [places]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    const p = byId.get(focus.id);
    if (p) map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), Math.min(14, map.getMaxZoom())), { duration: 0.6 });
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className="uv-map isolate h-full w-full" role="region" aria-label="Mapa de memórias. Use a lista ao lado para navegar pelo teclado." />;
}
