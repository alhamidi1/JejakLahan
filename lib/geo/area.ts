// Equal-area spherical excess math on WGS84 authalic radius (G11).
// Normative notes: docs/build/10-gotchas.md (G2, G3, G11).

export const WGS84_AUTHALIC_RADIUS_M = 6371007.181;

const DEG_TO_RAD = Math.PI / 180;

export type LonLat = readonly [number, number] | readonly [number, number, number];

export function roundCoord(val: number, decimals = 6): number {
  const rounded = Number(val.toFixed(decimals));
  return rounded === 0 ? 0 : rounded;
}

function normalizeUniqueRing(ring: readonly LonLat[]): Array<readonly [number, number]> {
  if (ring.length === 0) return [];
  const pts: Array<readonly [number, number]> = ring.map((p) => [p[0], p[1]]);
  if (pts.length > 1) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) {
      pts.pop();
    }
  }
  return pts;
}

function wrapDeltaLonRad(delta: number): number {
  if (delta > Math.PI) return delta - 2 * Math.PI;
  if (delta < -Math.PI) return delta + 2 * Math.PI;
  return delta;
}

/**
 * Computes polygon area in hectares using spherical excess on the WGS84 authalic sphere.
 * Accepts an open or closed ring of [lon, lat] (or [lon, lat, z]) positions in degrees.
 */
export function computePolygonAreaHa(ring: readonly LonLat[]): number {
  const pts = normalizeUniqueRing(ring);
  if (pts.length < 3) return 0;

  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const lon1 = p1[0] * DEG_TO_RAD;
    const lat1 = p1[1] * DEG_TO_RAD;
    const lon2 = p2[0] * DEG_TO_RAD;
    const lat2 = p2[1] * DEG_TO_RAD;

    const dLon = wrapDeltaLonRad(lon2 - lon1);
    sum += dLon * (Math.sin(lat1) + Math.sin(lat2));
  }

  const areaM2 = Math.abs((sum * WGS84_AUTHALIC_RADIUS_M * WGS84_AUTHALIC_RADIUS_M) / 2);
  return areaM2 / 10000;
}

/**
 * Naive raw-degree shoelace scaled by equatorial degree length without latitude cos factor.
 * Used in tests to demonstrate G11 mismatch against equal-area projection.
 */
export function computeNaiveDegreeAreaHa(ring: readonly LonLat[]): number {
  const pts = normalizeUniqueRing(ring);
  if (pts.length < 3) return 0;

  let twiceAreaDeg2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    twiceAreaDeg2 += p1[0] * p2[1] - p2[0] * p1[1];
  }

  const areaDeg2 = Math.abs(twiceAreaDeg2) / 2;
  const metersPerDeg = DEG_TO_RAD * WGS84_AUTHALIC_RADIUS_M;
  const areaM2 = areaDeg2 * metersPerDeg * metersPerDeg;
  return areaM2 / 10000;
}

/**
 * Computes the planar centroid [lon, lat] of a polygon ring, falling back to
 * arithmetic mean if the ring is degenerate.
 */
export function computeCentroid(ring: readonly LonLat[]): [number, number] {
  const pts = normalizeUniqueRing(ring);
  if (pts.length === 0) {
    throw new Error('Cannot compute centroid of empty ring');
  }
  if (pts.length < 3) {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of pts) {
      sx += x;
      sy += y;
    }
    return [sx / pts.length, sy / pts.length];
  }

  let twiceArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    const cross = x1 * y2 - x2 * y1;
    twiceArea += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }

  if (Math.abs(twiceArea) < 1e-18) {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of pts) {
      sx += x;
      sy += y;
    }
    return [sx / pts.length, sy / pts.length];
  }

  const factor = 1 / (3 * twiceArea);
  return [cx * factor, cy * factor];
}
