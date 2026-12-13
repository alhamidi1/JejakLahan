import { describe, expect, it } from 'vitest';
import { FOREST_CANOPY_PCT, evaluateR2 } from './r2';
import { evaluateR1 } from './r1';
import type { Plot, SourceBundle } from './types';

const TEST_DATE = '2026-12-13';

const SMALL_PLOT: Plot = {
  id: 'P004',
  name: 'Plot 4 (mock)',
  farmId: 'F002',
  farmName: 'Way Tenong (mock)',
  areaHa: 2.4,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [104.22, -5.08],
        [104.2214, -5.08],
        [104.2214, -5.0786],
        [104.22, -5.0786],
        [104.22, -5.08],
      ],
    ],
  },
  mock: true,
  hasFarmRecord: true,
};

const LARGE_PLOT: Plot = {
  ...SMALL_PLOT,
  id: 'P003',
  areaHa: 6.1,
};

function makeBundle(overrides: Partial<SourceBundle> = {}): SourceBundle {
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
      data: { treeCover2000Ha: 1.5, loss2001To2020Ha: 0.2 },
      source: 'umd_tree_cover_density_2000',
      version: 'v1.6',
      checkedAt: TEST_DATE,
    },
    legal: {
      ok: true,
      data: { rows: [{ state_forest: null, iucn_cat: null, ha: 2.4 }] },
      source: 'wdpa_protected_areas / idn_forest_area',
      version: 'v1.13',
      checkedAt: TEST_DATE,
    },
    alerts: {
      ok: true,
      data: { rows: [] },
      source: 'gfw_integrated_alerts',
      version: 'latest',
      checkedAt: TEST_DATE,
    },
    ...overrides,
  };
}

describe('R2: 2020 forest baseline', () => {
  it('exports FOREST_CANOPY_PCT = 10', () => {
    expect(FOREST_CANOPY_PCT).toBe(10);
  });

  it('V3: not forest in 2020 returns green and prevents R1 from firing even with a 2022 loss row', () => {
    // 2.4 ha plot threshold = max(0.5, 0.24) = 0.5 ha; remaining 2020 forest = 0.6 - 0.2 = 0.4 ha < 0.5 ha
    const bundle = makeBundle({
      loss: {
        ok: true,
        data: { rows: [{ yr: 2022, ha: 0.25 }] },
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_DATE,
      },
      baseline: {
        ok: true,
        data: { treeCover2000Ha: 0.6, loss2001To2020Ha: 0.2 },
        source: 'umd_tree_cover_density_2000',
        version: 'v1.6',
        checkedAt: TEST_DATE,
      },
    });

    const r2 = evaluateR2(SMALL_PLOT, bundle, TEST_DATE);
    expect(r2.baselineState).toBe('not_forest');
    expect(r2.hit).not.toBeNull();
    expect(r2.hit?.rule).toBe('R2');
    expect(r2.hit?.status).toBe('green');
    expect(r2.hit?.reason).toBe(
      'no 2020 forest inside the plot, so deforestation after the cutoff is not possible'
    );

    const r1Hit = evaluateR1(SMALL_PLOT, bundle, r2.baselineState, TEST_DATE);
    expect(r1Hit).toBeNull();
  });

  it('uses max(0.5, 10% of areaHa) threshold for larger plots', () => {
    // 6.1 ha plot threshold = max(0.5, 0.61) = 0.61 ha; remaining = 0.58 < 0.61 -> not_forest
    const notForestBundle = makeBundle({
      baseline: {
        ok: true,
        data: { treeCover2000Ha: 0.8, loss2001To2020Ha: 0.22 },
        source: 'umd_tree_cover_density_2000',
        version: 'v1.6',
        checkedAt: TEST_DATE,
      },
    });
    expect(evaluateR2(LARGE_PLOT, notForestBundle, TEST_DATE).baselineState).toBe(
      'not_forest'
    );

    // remaining = 0.61 >= 0.61 -> forest, passes silently
    const forestBundle = makeBundle({
      baseline: {
        ok: true,
        data: { treeCover2000Ha: 0.81, loss2001To2020Ha: 0.2 },
        source: 'umd_tree_cover_density_2000',
        version: 'v1.6',
        checkedAt: TEST_DATE,
      },
    });
    const r2Forest = evaluateR2(LARGE_PLOT, forestBundle, TEST_DATE);
    expect(r2Forest.baselineState).toBe('forest');
    expect(r2Forest.hit).toBeNull();
  });

  it('V4: baseline source failed returns yellow naming 2020 forest baseline', () => {
    const bundle = makeBundle({
      baseline: {
        ok: false,
        data: null,
        source: 'umd_tree_cover_density_2000',
        version: 'v1.6',
        checkedAt: TEST_DATE,
        error: 'upstream error',
        errorKind: 'error',
      },
    });

    const r2 = evaluateR2(SMALL_PLOT, bundle, TEST_DATE);
    expect(r2.baselineState).toBe('unknown');
    expect(r2.hit).not.toBeNull();
    expect(r2.hit?.rule).toBe('R2');
    expect(r2.hit?.status).toBe('yellow');
    expect(r2.hit?.reason).toBe('R2 source unavailable: 2020 forest baseline');
    expect(r2.hit?.source).toBe('umd_tree_cover_density_2000');
  });
});
