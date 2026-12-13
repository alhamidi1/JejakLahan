import { describe, expect, it } from 'vitest';
import {
  WGS84_AUTHALIC_RADIUS_M,
  computeCentroid,
  computeNaiveDegreeAreaHa,
  computePolygonAreaHa,
  roundCoord,
} from './area';

function make100mSquareAtLat(latDeg: number, lonDeg = 104.2): [number, number][] {
  const radPerMeterLat = 1 / WGS84_AUTHALIC_RADIUS_M;
  const dLatDeg = (100 * radPerMeterLat * 180) / Math.PI;
  const latRad = (latDeg * Math.PI) / 180;
  const dLonDeg = (100 * radPerMeterLat * 180) / (Math.PI * Math.cos(latRad));

  return [
    [lonDeg, latDeg],
    [lonDeg + dLonDeg, latDeg],
    [lonDeg + dLonDeg, latDeg + dLatDeg],
    [lonDeg, latDeg + dLatDeg],
    [lonDeg, latDeg],
  ];
}

describe('lib/geo/area', () => {
  it('computes a 100 m x 100 m polygon within 1% of 1.0 ha at Lampung Barat (-5.05 deg)', () => {
    const ring = make100mSquareAtLat(-5.05, 104.2);
    const areaHa = computePolygonAreaHa(ring);
    expect(areaHa).toBeGreaterThan(0.99);
    expect(areaHa).toBeLessThan(1.01);
  });

  it('computes a 100 m x 100 m polygon within 1% of 1.0 ha at mid-latitude (45 deg)', () => {
    const ring = make100mSquareAtLat(45, 10.0);
    const areaHa = computePolygonAreaHa(ring);
    expect(areaHa).toBeGreaterThan(0.99);
    expect(areaHa).toBeLessThan(1.01);
  });

  it('proves naive raw-degree calculation disagrees (>10% error at 45 deg, G11)', () => {
    const ring = make100mSquareAtLat(45, 10.0);
    const equalAreaHa = computePolygonAreaHa(ring);
    const naiveHa = computeNaiveDegreeAreaHa(ring);
    const relError = Math.abs(naiveHa - equalAreaHa) / equalAreaHa;
    expect(relError).toBeGreaterThan(0.1);
  });

  it('computes centroid and rounds coordinates without -0', () => {
    const square: [number, number][] = [
      [104.1, -5.1],
      [104.2, -5.1],
      [104.2, -5.0],
      [104.1, -5.0],
      [104.1, -5.1],
    ];
    const [cx, cy] = computeCentroid(square);
    expect(cx).toBeCloseTo(104.15, 6);
    expect(cy).toBeCloseTo(-5.05, 6);
    expect(roundCoord(104.123456789)).toBe(104.123457);
    expect(Object.is(roundCoord(-0.0000001), 0)).toBe(true);
  });
});
