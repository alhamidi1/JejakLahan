import { describe, expect, it } from 'vitest';
import { loadPlots } from '@/lib/fixtures';
import { boundsContainsPoint, computePlotsBounds, getGeometryCentroid } from './bounds';

describe('lib/geo/bounds (FIX-2)', () => {
  it('computes initial bounds containing all 8 fixture plot centroids', () => {
    const plots = loadPlots();
    expect(plots).toHaveLength(8);

    const bounds = computePlotsBounds(plots);
    expect(bounds).not.toBeNull();

    const [[minLon, minLat], [maxLon, maxLat]] = bounds!;
    expect(minLon).toBeLessThan(maxLon);
    expect(minLat).toBeLessThan(maxLat);

    for (const plot of plots) {
      const centroid = getGeometryCentroid(plot.geometry);
      expect(boundsContainsPoint(bounds!, centroid)).toBe(true);
    }
  });

  it('returns null for an empty plot list', () => {
    expect(computePlotsBounds([])).toBeNull();
  });
});
