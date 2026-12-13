import { describe, expect, it } from 'vitest';
import { evaluateR3 } from './r3';
import type { Plot, SourceBundle } from './types';

const TEST_DATE = '2026-12-13';

const PLOT: Plot = {
  id: 'P002',
  name: 'Plot 2 (mock)',
  farmId: 'F001',
  farmName: 'Sumber Jaya (mock)',
  areaHa: 5.2,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [104.14, -5.05],
        [104.1422, -5.05],
        [104.1422, -5.0479],
        [104.14, -5.0479],
        [104.14, -5.05],
      ],
    ],
  },
  mock: true,
  hasFarmRecord: true,
};

function makeBundle(legal: SourceBundle['legal']): SourceBundle {
  return {
    loss: {
      ok: true,
      data: { rows: [] },
      source: 'umd_tree_cover_loss',
      version: 'v1.13',
      checkedAt: TEST_DATE,
    },
    baseline: {
      ok: true,
      data: { treeCover2000Ha: 4.5, loss2001To2020Ha: 0.1 },
      source: 'umd_tree_cover_density_2000',
      version: 'v1.6',
      checkedAt: TEST_DATE,
    },
    legal,
    alerts: {
      ok: true,
      data: { rows: [] },
      source: 'gfw_integrated_alerts',
      version: 'latest',
      checkedAt: TEST_DATE,
    },
  };
}

describe('R3: protected area and state forest', () => {
  it('V5: state forest class present returns yellow with class named', () => {
    const bundle = makeBundle({
      ok: true,
      data: { rows: [{ state_forest: 'HL', iucn_cat: null, ha: 5.2 }] },
      source: 'wdpa_protected_areas / idn_forest_area',
      version: 'v1.13',
      checkedAt: TEST_DATE,
    });

    const hit = evaluateR3(PLOT, bundle, TEST_DATE);
    expect(hit).not.toBeNull();
    expect(hit?.rule).toBe('R3');
    expect(hit?.status).toBe('yellow');
    expect(hit?.reason).toContain(
      'inside state forest area (class HL); the right to farm must be documented'
    );
    expect(hit?.hectares).toBe(5.2);
  });

  it('V6: WDPA IUCN category present returns yellow with category named', () => {
    const bundle = makeBundle({
      ok: true,
      data: { rows: [{ state_forest: null, iucn_cat: 'II', ha: 1.85 }] },
      source: 'wdpa_protected_areas / idn_forest_area',
      version: 'v1.13',
      checkedAt: TEST_DATE,
    });

    const hit = evaluateR3(PLOT, bundle, TEST_DATE);
    expect(hit).not.toBeNull();
    expect(hit?.rule).toBe('R3');
    expect(hit?.status).toBe('yellow');
    expect(hit?.reason).toContain('overlaps a protected area (IUCN category II)');
    expect(hit?.hectares).toBe(1.85);
  });

  it('V7: legal source returning no rows or failed returns yellow (never a pass)', () => {
    const emptyRowsBundle = makeBundle({
      ok: true,
      data: { rows: [] },
      source: 'wdpa_protected_areas / idn_forest_area',
      version: 'v1.13',
      checkedAt: TEST_DATE,
    });

    const emptyHit = evaluateR3(PLOT, emptyRowsBundle, TEST_DATE);
    expect(emptyHit?.rule).toBe('R3');
    expect(emptyHit?.status).toBe('yellow');
    expect(emptyHit?.reason).toBe('R3 source unavailable: protected areas');

    const failedBundle = makeBundle({
      ok: false,
      data: null,
      source: 'wdpa_protected_areas / idn_forest_area',
      version: 'v1.13',
      checkedAt: TEST_DATE,
      error: '429',
      errorKind: 'rate_limit',
    });

    const failedHit = evaluateR3(PLOT, failedBundle, TEST_DATE);
    expect(failedHit?.rule).toBe('R3');
    expect(failedHit?.status).toBe('yellow');
    expect(failedHit?.reason).toBe('R3 source unavailable: protected areas');
  });

  it('returns null when legal rows show zero protected area and zero state forest overlap', () => {
    const bundle = makeBundle({
      ok: true,
      data: { rows: [{ state_forest: null, iucn_cat: null, ha: 5.2 }] },
      source: 'wdpa_protected_areas / idn_forest_area',
      version: 'v1.13',
      checkedAt: TEST_DATE,
    });

    expect(evaluateR3(PLOT, bundle, TEST_DATE)).toBeNull();
  });
});
