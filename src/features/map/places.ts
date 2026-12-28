/**
 * Agrupamento de memórias em lugares para o mapa. Tudo roda no aparelho: as
 * coordenadas nunca saem daqui (os blocos de mapa do OpenStreetMap, quando
 * autorizados, recebem só a região visualizada, não os pontos).
 */
import Supercluster from 'supercluster';
import type { MemoryEvent } from '@/domain/schema';

export interface Place {
  id: string;
  name: string;
  lat: number;
  lon: number;
  events: MemoryEvent[];
}

export interface PlaceProps {
  placeId: string;
  count: number;
}

const hasCoords = (e: MemoryEvent) => e.location?.latitude != null && e.location?.longitude != null;

/** Agrupa por coordenadas (≈1 m de precisão) e nome; memórias sem coordenadas ficam de fora. */
export function placesFromEvents(events: MemoryEvent[]): Place[] {
  const map = new Map<string, Place>();
  for (const e of events) {
    if (!hasCoords(e)) continue;
    const lat = +e.location!.latitude!.toFixed(5);
    const lon = +e.location!.longitude!.toFixed(5);
    const name = e.location!.name?.trim() || 'Local sem nome';
    const id = `${lat},${lon},${name}`;
    const place = map.get(id) ?? { id, name, lat, lon, events: [] };
    place.events.push(e);
    map.set(id, place);
  }
  return [...map.values()].sort((a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name, 'pt-BR'));
}

/** Memórias que têm nome de local, mas não coordenadas: aparecem numa lista à parte. */
export function namedWithoutCoords(events: MemoryEvent[]): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  for (const e of events) {
    const n = e.location?.name?.trim();
    if (n && !hasCoords(e)) counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

export function buildClusterIndex(places: Place[]) {
  const index = new Supercluster<PlaceProps, { count: number }>({
    radius: 56,
    maxZoom: 17,
    map: (p) => ({ count: p.count }),
    reduce: (acc, p) => {
      acc.count += p.count;
    },
  });
  index.load(
    places.map((p) => ({
      type: 'Feature' as const,
      properties: { placeId: p.id, count: p.events.length },
      geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
    })),
  );
  return index;
}

/** Limites [oeste, sul, leste, norte] que englobam os lugares, com margem; null se não houver lugares. */
export function placesBounds(places: Place[]): [[number, number], [number, number]] | null {
  if (!places.length) return null;
  let s = 90,
    w = 180,
    n = -90,
    e = -180;
  for (const p of places) {
    s = Math.min(s, p.lat);
    n = Math.max(n, p.lat);
    w = Math.min(w, p.lon);
    e = Math.max(e, p.lon);
  }
  return [
    [s, w],
    [n, e],
  ];
}

/**
 * Anéis que cruzam o antimeridiano (Fiji, Rússia, Antártida…) são desenhados pelo
 * Leaflet como uma faixa atravessando o mundo. Desloca as longitudes negativas
 * desses anéis em +360° para que fiquem contínuos.
 */
export function fixAntimeridian(geo: GeoJSON.FeatureCollection): GeoJSON.FeatureCollection {
  const fixRing = (ring: number[][]) => {
    let crosses = false;
    for (let i = 1; i < ring.length; i++) if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) crosses = true;
    return crosses ? ring.map(([x, y]) => [x < 0 ? x + 360 : x, y]) : ring;
  };
  for (const f of geo.features) {
    const g = f.geometry;
    if (g?.type === 'Polygon') g.coordinates = g.coordinates.map(fixRing);
    else if (g?.type === 'MultiPolygon') g.coordinates = g.coordinates.map((poly) => poly.map(fixRing));
  }
  return geo;
}
