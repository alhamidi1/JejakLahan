import { describe, expect, it } from 'vitest';
import { evaluateR1 } from './r1';
import type { Plot, SourceBundle } from './types';

const TEST_DATE = '2026-12-13';

const PLOT: Plot = {
  id: 'P003',
  name: 'Plot 3 (mock)',
  farmId: 'F002',
  farmName: 'Way Tenong (mock)',
  areaHa: 6.1,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [104.2, -5.06],
        [104.2025, -5.06],
        [104.2025, -5.0578],
        [104.2, -5.0578],
        [104.2, -5.06],
      ],
    ],
  },
  mock: true,
  hasFarmRecord: true,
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
      data: { treeCover2000Ha: 5.5, loss2001To2020Ha: 0.2 },
      source: 'umd_tree_cover_density_2000',
      version: 'v1.6',
      checkedAt: TEST_DATE,
    },
    legal: {
      ok: true,
      data: { rows: [{ state_forest: null, iucn_cat: null, ha: 6.1 }] },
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

describe('R1: deforestation after the cutoff', () => {
  it('V1: forest in 2020 with 0.34 ha lost in 2022 returns red with hectares and years', () => {
    const bundle = makeBundle({
      loss: {
        ok: true,
        data: {
          rows: [
            { yr: 2019, ha: 0.2 },
            { yr: 2022, ha: 0.34 },
          ],
        },
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_DATE,
      },
    });

    const hit = evaluateR1(PLOT, bundle, 'forest', TEST_DATE);
    expect(hit).not.toBeNull();
    expect(hit?.rule).toBe('R1');
    expect(hit?.status).toBe('red');
    expect(hit?.hectares).toBe(0.34);
    expect(hit?.years).toEqual([2022]);
    expect(hit?.source).toBe('umd_tree_cover_loss');
  });

  it('aggregates multiple post-2020 years sorted ascending and ignores pre-2021 rows', () => {
    const bundle = makeBundle({
      loss: {
        ok: true,
        data: {
          rows: [
            { yr: 2020, ha: 1.1 },
            { yr: 2023, ha: 0.18 },
            { yr: 2021, ha: 0.12 },
            { yr: 2023, ha: 0.05 },
          ],
        },
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_DATE,
      },
    });

    const hit = evaluateR1(PLOT, bundle, 'forest', TEST_DATE);
    expect(hit?.status).toBe('red');
    expect(hit?.hectares).toBe(0.35);
    expect(hit?.years).toEqual([2021, 2023]);
  });

  it('V2: loss source failed returns yellow naming tree cover loss', () => {
    const bundle = makeBundle({
      loss: {
        ok: false,
        data: null,
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_DATE,
        error: 'upstream timeout',
        errorKind: 'timeout',
      },
    });

    const hit = evaluateR1(PLOT, bundle, 'forest', TEST_DATE);
    expect(hit).not.toBeNull();
    expect(hit?.rule).toBe('R1');
    expect(hit?.status).toBe('yellow');
    expect(hit?.reason).toBe('R1 source unavailable: tree cover loss');
    expect(hit?.source).toBe('umd_tree_cover_loss');
  });

  it('returns null when baselineState is not_forest even with 2022 loss row', () => {
    const bundle = makeBundle({
      loss: {
        ok: true,
        data: { rows: [{ yr: 2022, ha: 0.34 }] },
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_DATE,
      },
    });

    const hit = evaluateR1(PLOT, bundle, 'not_forest', TEST_DATE);
    expect(hit).toBeNull();
  });

  it('returns null when 2020 forest has zero post-2020 loss rows', () => {
    const bundle = makeBundle({
      loss: {
        ok: true,
        data: { rows: [{ yr: 2018, ha: 0.4 }] },
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_DATE,
      },
    });

    const hit = evaluateR1(PLOT, bundle, 'forest', TEST_DATE);
    expect(hit).toBeNull();
  });
});
