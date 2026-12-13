import { describe, expect, it } from 'vitest';
import { resolveStatus, screen } from './engine';
import type { Plot, RuleHit, SourceBundle } from './types';

const TEST_CHECKED_AT = '2026-12-13T10:00:00.000Z';

const MOCK_PLOT: Plot = {
  id: 'P001',
  name: 'Plot 1 (mock)',
  farmId: 'F001',
  farmName: 'Sumber Jaya (mock)',
  areaHa: 1.5,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [104.45, -5.02],
        [104.451, -5.02],
        [104.451, -5.019],
        [104.45, -5.019],
        [104.45, -5.02],
      ],
    ],
  },
  mock: true,
};

describe('rule engine skeleton (T04)', () => {
  it('V0: every source failed returns yellow with R1, R2, R3, R4 hits and none green', () => {
    const failedBundle: SourceBundle = {
      loss: {
        ok: false,
        data: null,
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
        error: 'upstream error',
        errorKind: 'error',
      },
      baseline: {
        ok: false,
        data: null,
        source: 'umd_tree_cover_density_2000',
        version: 'v1.6',
        checkedAt: TEST_CHECKED_AT,
        error: 'timeout',
        errorKind: 'timeout',
      },
      legal: {
        ok: false,
        data: null,
        source: 'wdpa_protected_areas / idn_forest_area',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
        error: 'empty',
        errorKind: 'empty',
      },
      alerts: {
        ok: false,
        data: null,
        source: 'gfw_integrated_alerts',
        version: 'latest',
        checkedAt: TEST_CHECKED_AT,
        error: '429 rate limited',
        errorKind: 'rate_limit',
      },
      photo: {
        ok: false,
        data: null,
        source: 'gemini-4-hydrogen',
        checkedAt: TEST_CHECKED_AT,
        error: 'missing key',
        errorKind: 'missing_key',
      },
    };

    const result = screen(MOCK_PLOT, failedBundle, TEST_CHECKED_AT);

    expect(result.plotId).toBe('P001');
    expect(result.status).toBe('yellow');
    expect(result.checkedAt).toBe(TEST_CHECKED_AT);
    expect(result.hits.map((h) => h.rule)).toEqual(['R1', 'R2', 'R3', 'R4']);
    expect(result.hits.every((h) => h.status === 'yellow')).toBe(true);
    expect(result.hits.some((h) => h.status === 'green')).toBe(false);
    expect(result.hits[0].source).toBe('umd_tree_cover_loss');
    expect(result.hits[1].source).toBe('umd_tree_cover_density_2000');
    expect(result.hits[2].source).toBe('wdpa_protected_areas / idn_forest_area');
    expect(result.hits[3].source).toBe('gfw_integrated_alerts');
    expect(result.hits[3].photoUnavailable).toBe(true);
  });

  it('precedence: red is final over yellow, yellow overrides green, cleared hits do not block green', () => {
    const redAndYellow: RuleHit[] = [
      {
        rule: 'R1',
        status: 'red',
        reason: 'loss detected',
        source: 'umd_tree_cover_loss',
        checkedAt: TEST_CHECKED_AT,
      },
      {
        rule: 'R3',
        status: 'yellow',
        reason: 'overlaps state forest',
        source: 'idn_forest_area',
        checkedAt: TEST_CHECKED_AT,
      },
    ];
    expect(resolveStatus(redAndYellow)).toBe('red');

    const clearedYellow: RuleHit[] = [
      {
        rule: 'R4',
        status: 'yellow',
        reason: 'land use confirmed by photo',
        source: 'gemini-4-hydrogen',
        checkedAt: TEST_CHECKED_AT,
        cleared: true,
      },
    ];
    expect(resolveStatus(clearedYellow)).toBe('green');

    const unclearedAndCleared: RuleHit[] = [
      {
        rule: 'R3',
        status: 'yellow',
        reason: 'overlaps state forest',
        source: 'idn_forest_area',
        checkedAt: TEST_CHECKED_AT,
      },
      {
        rule: 'R4',
        status: 'yellow',
        reason: 'land use confirmed by photo',
        source: 'gemini-4-hydrogen',
        checkedAt: TEST_CHECKED_AT,
        cleared: true,
      },
    ];
    expect(resolveStatus(unclearedAndCleared)).toBe('yellow');
  });
});
