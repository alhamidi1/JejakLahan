import type { GeoJsonGeometry, GeoJsonPosition, Plot } from '@/lib/rules/types';
import { computeCentroid, type LonLat } from './area';

export type LngLatBoundsTuple = [[number, number], [number, number]];

const DEFAULT_CENTER: [number, number] = [104.22, -5.08];

export function getGeometryCentroid(geometry: GeoJsonGeometry): [number, number] {
  if (geometry.type === 'Point') {
    return [geometry.coordinates[0], geometry.coordinates[1]];
  }
  if (geometry.type === 'Polygon') {
    const ring = geometry.coordinates[0] as unknown as readonly LonLat[];
    return ring && ring.length > 0 ? computeCentroid(ring) : DEFAULT_CENTER;
  }
  const firstRing = geometry.coordinates[0]?.[0] as unknown as readonly LonLat[] | undefined;
  return firstRing && firstRing.length > 0 ? computeCentroid(firstRing) : DEFAULT_CENTER;
}

function collectPositions(geometry: GeoJsonGeometry, out: GeoJsonPosition[]): void {
  if (geometry.type === 'Point') {
    out.push(geometry.coordinates);
    return;
  }
  if (geometry.type === 'Polygon') {
    for (const ring of geometry.coordinates) {
      for (const pos of ring) {
        out.push(pos);
      }
    }
    return;
  }
  for (const poly of geometry.coordinates) {
    for (const ring of poly) {
      for (const pos of ring) {
        out.push(pos);
      }
    }
  }
}

export function computePlotsBounds(plots: readonly Plot[]): LngLatBoundsTuple | null {
  const positions: GeoJsonPosition[] = [];
  for (const plot of plots) {
    collectPositions(plot.geometry, positions);
  }
  if (positions.length === 0) {
    return null;
  }

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  for (const pos of positions) {
    const lon = pos[0];
    const lat = pos[1];
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

export function boundsContainsPoint(
  bounds: LngLatBoundsTuple,
  point: readonly [number, number]
): boolean {
  const [[minLon, minLat], [maxLon, maxLat]] = bounds;
  const [lon, lat] = point;
  return lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;
}
