import { describe, expect, it } from 'vitest';
import { makeEvent } from '@/test/factories';
import { buildClusterIndex, fixAntimeridian, namedWithoutCoords, placesBounds, placesFromEvents } from './places';

const at = (id: string, name: string | null, latitude: number | null, longitude: number | null) => makeEvent({ id, location: { name, latitude, longitude } });

describe('lugares do mapa', () => {
  const events = [
    at('a', 'Parque', -23.58741, -46.65761),
    at('b', 'Parque', -23.587411, -46.657609),
    at('c', 'Praia', -23.4949, -45.0846),
    at('d', 'Casa', null, null),
    at('e', null, -22.9, -47.06),
    makeEvent({ id: 'f', location: null }),
  ];

  it('agrupa memórias no mesmo ponto e ignora as sem coordenadas', () => {
    const places = placesFromEvents(events);
    expect(places.map((p) => [p.name, p.events.length])).toEqual([
      ['Parque', 2],
      ['Local sem nome', 1],
      ['Praia', 1],
    ]);
  });

  it('lista locais nomeados sem coordenadas', () => {
    expect(namedWithoutCoords(events)).toEqual([{ name: 'Casa', count: 1 }]);
  });

  it('agrupa pontos próximos em zoom baixo e soma as memórias', () => {
    const index = buildClusterIndex(placesFromEvents(events));
    const world = index.getClusters([-180, -85, 180, 85], 2);
    expect(world).toHaveLength(1);
    expect(world[0].properties.count ?? (world[0].properties as { point_count: number }).point_count).toBe(4);
    const close = index.getClusters([-180, -85, 180, 85], 14);
    expect(close).toHaveLength(3);
  });

  it('calcula limites dos lugares', () => {
    expect(placesBounds([])).toBeNull();
    expect(placesBounds(placesFromEvents(events))).toEqual([
      [-23.58741, -47.06],
      [-22.9, -45.0846],
    ]);
  });

  it('corrige anéis que cruzam o antimeridiano', () => {
    const geo = fixAntimeridian({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [179, -16],
                [-179.5, -16],
                [-179.5, -17],
                [179, -17],
                [179, -16],
              ],
            ],
          },
        },
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [-50, -10],
                [-40, -10],
                [-40, -20],
                [-50, -10],
              ],
            ],
          },
        },
      ],
    });
    expect((geo.features[0].geometry as GeoJSON.Polygon).coordinates[0].map(([x]) => x)).toEqual([179, 180.5, 180.5, 179, 179]);
    expect((geo.features[1].geometry as GeoJSON.Polygon).coordinates[0][0]).toEqual([-50, -10]);
  });
});
