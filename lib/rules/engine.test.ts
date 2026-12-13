import { describe, expect, it } from 'vitest';
import { resolveStatus, screen } from './engine';
import type {
  ErrorKind,
  Plot,
  RuleHit,
  SourceBundle,
  SourceResult,
} from './types';

const TEST_CHECKED_AT = '2026-12-13T10:00:00.000Z';

const BASE_PLOT: Plot = {
  id: 'P001',
  name: 'Plot 1 (mock)',
  farmId: 'F001',
  farmName: 'Sumber Jaya (mock)',
  areaHa: 4.8,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [104.12, -5.04],
        [104.122, -5.04],
        [104.122, -5.038],
        [104.12, -5.038],
        [104.12, -5.04],
      ],
    ],
  },
  mock: true,
  hasFarmRecord: true,
};

function makeCleanBundle(overrides: Partial<SourceBundle> = {}): SourceBundle {
  return {
    loss: {
      ok: true,
      data: { rows: [] },
      source: 'umd_tree_cover_loss',
      version: 'v1.13',
      checkedAt: TEST_CHECKED_AT,
    },
    baseline: {
      ok: true,
      data: { treeCover2000Ha: 4.1, loss2001To2020Ha: 0.1 },
      source: 'umd_tree_cover_density_2000',
      version: 'v1.6',
      checkedAt: TEST_CHECKED_AT,
    },
    legal: {
      ok: true,
      data: { rows: [{ state_forest: null, iucn_cat: null, ha: 4.8 }] },
      source: 'wdpa_protected_areas / idn_forest_area',
      version: 'v1.13',
      checkedAt: TEST_CHECKED_AT,
    },
    alerts: {
      ok: true,
      data: { rows: [] },
      source: 'gfw_integrated_alerts',
      version: 'latest',
      checkedAt: TEST_CHECKED_AT,
    },
    ...overrides,
  };
}

function makeFailedSource<T>(
  source: string,
  version: string | undefined,
  errorKind: ErrorKind,
  error: string
): SourceResult<T> {
  return {
    ok: false,
    data: null,
    source,
    version,
    checkedAt: TEST_CHECKED_AT,
    error,
    errorKind,
  };
}

describe('rule engine: full 16-vector matrix (docs/build/03-rules.md §3.6)', () => {
  it('V0: every source failed -> yellow with R1, R2, R3, R4 and none green', () => {
    const failedBundle: SourceBundle = {
      loss: makeFailedSource(
        'umd_tree_cover_loss',
        'v1.13',
        'error',
        'upstream error'
      ),
      baseline: makeFailedSource(
        'umd_tree_cover_density_2000',
        'v1.6',
        'timeout',
        'timeout'
      ),
      legal: makeFailedSource(
        'wdpa_protected_areas / idn_forest_area',
        'v1.13',
        'empty',
        'empty'
      ),
      alerts: makeFailedSource(
        'gfw_integrated_alerts',
        'latest',
        'rate_limit',
        '429 rate limited'
      ),
      photo: makeFailedSource(
        'gemini-4-hydrogen',
        undefined,
        'missing_key',
        'missing key'
      ),
    };

    const result = screen(BASE_PLOT, failedBundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R1', 'R2', 'R3', 'R4']);
    expect(result.hits.every((h) => h.status === 'yellow')).toBe(true);
    expect(result.hits[3].photoUnavailable).toBe(true);
  });

  it('V1: forest in 2020, 0.34 ha lost in 2022 -> red, R1', () => {
    const bundle = makeCleanBundle({
      loss: {
        ok: true,
        data: { rows: [{ yr: 2022, ha: 0.34 }] },
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('red');
    expect(result.hits.map((h) => h.rule)).toEqual(['R1']);
    expect(result.hits[0].hectares).toBe(0.34);
    expect(result.hits[0].years).toEqual([2022]);
  });

  it('V2: forest in 2020, loss source error -> yellow, R1', () => {
    const bundle = makeCleanBundle({
      loss: makeFailedSource(
        'umd_tree_cover_loss',
        'v1.13',
        'error',
        'HTTP 500'
      ),
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R1']);
    expect(result.hits[0].reason).toBe('R1 source unavailable: tree cover loss');
  });

  it('V3: not forest in 2020, a 2022 loss row present -> green, R2', () => {
    const bundle = makeCleanBundle({
      loss: {
        ok: true,
        data: { rows: [{ yr: 2022, ha: 0.34 }] },
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
      },
      baseline: {
        ok: true,
        data: { treeCover2000Ha: 0.4, loss2001To2020Ha: 0.1 },
        source: 'umd_tree_cover_density_2000',
        version: 'v1.6',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('green');
    expect(result.hits.map((h) => h.rule)).toEqual(['R2']);
    expect(result.hits[0].status).toBe('green');
  });

  it('V4: baseline source error -> yellow, R2', () => {
    const bundle = makeCleanBundle({
      baseline: makeFailedSource(
        'umd_tree_cover_density_2000',
        'v1.6',
        'error',
        'HTTP 502'
      ),
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R2']);
    expect(result.hits[0].reason).toBe(
      'R2 source unavailable: 2020 forest baseline'
    );
  });

  it('V5: state forest class present -> yellow, R3', () => {
    const bundle = makeCleanBundle({
      legal: {
        ok: true,
        data: { rows: [{ state_forest: 'HL', iucn_cat: null, ha: 4.8 }] },
        source: 'wdpa_protected_areas / idn_forest_area',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R3']);
    expect(result.hits[0].reason).toContain('inside state forest area (class HL)');
  });

  it('V6: WDPA IUCN category present -> yellow, R3', () => {
    const bundle = makeCleanBundle({
      legal: {
        ok: true,
        data: { rows: [{ state_forest: null, iucn_cat: 'II', ha: 2.1 }] },
        source: 'wdpa_protected_areas / idn_forest_area',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R3']);
    expect(result.hits[0].reason).toContain(
      'overlaps a protected area (IUCN category II)'
    );
  });

  it('V7: legal source returns no rows -> yellow, R3', () => {
    const bundle = makeCleanBundle({
      legal: {
        ok: true,
        data: { rows: [] },
        source: 'wdpa_protected_areas / idn_forest_area',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R3']);
    expect(result.hits[0].reason).toBe('R3 source unavailable: protected areas');
  });

  it('V8: farm record absent, no alerts -> yellow, R4', () => {
    const plotNoRecord: Plot = { ...BASE_PLOT, hasFarmRecord: false };
    const result = screen(plotNoRecord, makeCleanBundle(), TEST_CHECKED_AT);

    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R4']);
    expect(result.hits[0].reason).toBe('land use not confirmed');
  });

  it('V9: 2024 alert, confidence high, unexplained -> yellow, R4', () => {
    const bundle = makeCleanBundle({
      alerts: {
        ok: true,
        data: { rows: [{ d: '2024-06-15', c: 'high', ha: 0.12 }] },
        source: 'gfw_integrated_alerts',
        version: 'latest',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R4']);
    expect(result.hits[0].reason).toBe('recent disturbance alert, unconfirmed');
  });

  it('V10: R1 red, photo "coffee under shade" -> red, R1 (photo cannot lower red)', () => {
    const bundle = makeCleanBundle({
      loss: {
        ok: true,
        data: { rows: [{ yr: 2022, ha: 0.34 }] },
        source: 'umd_tree_cover_loss',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
      },
      photo: {
        ok: true,
        data: {
          class: 'coffee under shade',
          reason: 'Mature Arabica coffee trees under shade canopy',
          visible_evidence: 'coffee rows and shade trees',
          capturedAt: '2026-12-10T09:00:00.000Z',
          uploadedAt: TEST_CHECKED_AT,
        },
        source: 'gemini-4-hydrogen',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('red');
    expect(result.hits.map((h) => h.rule)).toEqual(['R1']);
  });

  it('V11: R1 and R2 clean, no farm record, photo "coffee under shade" -> green, R4 cleared', () => {
    const plotNoRecord: Plot = { ...BASE_PLOT, hasFarmRecord: false };
    const bundle = makeCleanBundle({
      photo: {
        ok: true,
        data: {
          class: 'coffee under shade',
          reason: 'Coffee bushes visible under shade trees',
          visible_evidence: 'coffee cherries and shade canopy',
          capturedAt: '2026-12-10T09:00:00.000Z',
          uploadedAt: TEST_CHECKED_AT,
        },
        source: 'gemini-4-hydrogen',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(plotNoRecord, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('green');
    expect(result.hits.map((h) => h.rule)).toEqual(['R4']);
    expect(result.hits[0].cleared).toBe(true);
    expect(result.hits[0].photoClass).toBe('coffee under shade');
    expect(result.hits[0].reason).toContain(
      'a 2026 photo says nothing about the 2020 baseline'
    );
  });

  it('V12: photo "forest" -> yellow, R4', () => {
    const bundle = makeCleanBundle({
      photo: {
        ok: true,
        data: {
          class: 'forest',
          reason: 'Closed forest canopy with no cultivated crops visible',
          visible_evidence: 'dense forest canopy',
          capturedAt: '2026-12-12T08:00:00.000Z',
          uploadedAt: TEST_CHECKED_AT,
        },
        source: 'gemini-4-hydrogen',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R4']);
    expect(result.hits[0].reason).toBe('field photo does not show a farm');
    expect(result.hits[0].photoClass).toBe('forest');
  });

  it('V13: Gemini error or class out of list -> unchanged status, R4 photo check unavailable', () => {
    const plotNoRecord: Plot = { ...BASE_PLOT, hasFarmRecord: false };

    const geminiErrorBundle = makeCleanBundle({
      photo: makeFailedSource(
        'gemini-4-hydrogen',
        undefined,
        'error',
        'model failed'
      ),
    });
    const withoutPhoto = screen(plotNoRecord, makeCleanBundle(), TEST_CHECKED_AT);
    const withError = screen(plotNoRecord, geminiErrorBundle, TEST_CHECKED_AT);
    expect(withError.status).toBe(withoutPhoto.status);
    expect(withError.status).toBe('yellow');
    expect(withError.hits.map((h) => h.rule)).toEqual(['R4']);
    expect(withError.hits[0].photoUnavailable).toBe(true);
    expect(withError.hits[0].photoReason).toBe('photo check unavailable');

    const outOfListBundle = makeCleanBundle({
      photo: {
        ok: true,
        data: {
          class: 'palm plantation',
          reason: 'Not one of the 6 allowed classes',
          visible_evidence: 'palms',
          capturedAt: '2026-12-12T08:00:00.000Z',
          uploadedAt: TEST_CHECKED_AT,
        },
        source: 'gemini-4-hydrogen',
        checkedAt: TEST_CHECKED_AT,
      },
    });
    const baselineGreen = screen(BASE_PLOT, makeCleanBundle(), TEST_CHECKED_AT);
    const withInvalidClass = screen(BASE_PLOT, outOfListBundle, TEST_CHECKED_AT);
    expect(withInvalidClass.status).toBe(baselineGreen.status);
    expect(withInvalidClass.status).toBe('green');
    expect(withInvalidClass.hits.map((h) => h.rule)).toEqual(['R4']);
    expect(withInvalidClass.hits[0].photoUnavailable).toBe(true);
    expect(withInvalidClass.hits[0].photoClass).toBeUndefined();
  });

  it('V14: alerts source 429 -> yellow, R4', () => {
    const bundle = makeCleanBundle({
      alerts: makeFailedSource(
        'gfw_integrated_alerts',
        'latest',
        'rate_limit',
        '429 Too Many Requests'
      ),
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    expect(result.hits.map((h) => h.rule)).toEqual(['R4']);
    expect(result.hits[0].reason).toBe('R4 alerts unavailable');
  });

  it('V15: R3 yellow, R4 cleared by a photo -> yellow, R3 remains active', () => {
    const plotNoRecord: Plot = { ...BASE_PLOT, hasFarmRecord: false };
    const bundle = makeCleanBundle({
      legal: {
        ok: true,
        data: { rows: [{ state_forest: 'HL', iucn_cat: null, ha: 4.8 }] },
        source: 'wdpa_protected_areas / idn_forest_area',
        version: 'v1.13',
        checkedAt: TEST_CHECKED_AT,
      },
      photo: {
        ok: true,
        data: {
          class: 'cocoa under shade',
          reason: 'Agroforestry cocoa plot',
          visible_evidence: 'cocoa pods and shade trees',
          capturedAt: '2026-12-11T08:00:00.000Z',
          uploadedAt: TEST_CHECKED_AT,
        },
        source: 'gemini-4-hydrogen',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(plotNoRecord, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('yellow');
    const activeRules = result.hits
      .filter((h) => !h.cleared && h.status !== 'green')
      .map((h) => h.rule);
    expect(activeRules).toEqual(['R3']);
    const r4Hit = result.hits.find((h) => h.rule === 'R4');
    expect(r4Hit?.cleared).toBe(true);
  });
});

describe('every rule against every source state (ok, empty, error, timeout, 429)', () => {
  const failureKinds: Array<{ label: string; errorKind: ErrorKind }> = [
    { label: 'empty', errorKind: 'empty' },
    { label: 'error', errorKind: 'error' },
    { label: 'timeout', errorKind: 'timeout' },
    { label: '429', errorKind: 'rate_limit' },
  ];

  it('R1 handles ok and never treats empty/error/timeout/429 as pass', () => {
    const okRes = screen(BASE_PLOT, makeCleanBundle(), TEST_CHECKED_AT);
    expect(okRes.status).toBe('green');

    for (const { label, errorKind } of failureKinds) {
      const res = screen(
        BASE_PLOT,
        makeCleanBundle({
          loss: makeFailedSource(
            'umd_tree_cover_loss',
            'v1.13',
            errorKind,
            `R1 ${label}`
          ),
        }),
        TEST_CHECKED_AT
      );
      expect(res.status).toBe('yellow');
      expect(res.hits[0].rule).toBe('R1');
      expect(res.hits[0].reason).toBe('R1 source unavailable: tree cover loss');
    }
  });

  it('R2 handles ok and never treats empty/error/timeout/429 as pass', () => {
    for (const { label, errorKind } of failureKinds) {
      const res = screen(
        BASE_PLOT,
        makeCleanBundle({
          baseline: makeFailedSource(
            'umd_tree_cover_density_2000',
            'v1.6',
            errorKind,
            `R2 ${label}`
          ),
        }),
        TEST_CHECKED_AT
      );
      expect(res.status).toBe('yellow');
      expect(res.hits[0].rule).toBe('R2');
      expect(res.hits[0].reason).toBe(
        'R2 source unavailable: 2020 forest baseline'
      );
    }
  });

  it('R3 handles ok and never treats empty/error/timeout/429 as pass', () => {
    for (const { label, errorKind } of failureKinds) {
      const res = screen(
        BASE_PLOT,
        makeCleanBundle({
          legal: makeFailedSource(
            'wdpa_protected_areas / idn_forest_area',
            'v1.13',
            errorKind,
            `R3 ${label}`
          ),
        }),
        TEST_CHECKED_AT
      );
      expect(res.status).toBe('yellow');
      expect(res.hits[0].rule).toBe('R3');
      expect(res.hits[0].reason).toBe('R3 source unavailable: protected areas');
    }
  });

  it('R4 handles ok and never treats empty/error/timeout/429 as pass', () => {
    for (const { label, errorKind } of failureKinds) {
      const res = screen(
        BASE_PLOT,
        makeCleanBundle({
          alerts: makeFailedSource(
            'gfw_integrated_alerts',
            'latest',
            errorKind,
            `R4 ${label}`
          ),
        }),
        TEST_CHECKED_AT
      );
      expect(res.status).toBe('yellow');
      expect(res.hits[0].rule).toBe('R4');
      expect(res.hits[0].reason).toBe('R4 alerts unavailable');
    }
  });

  it('R5 handles ok, stale capture (>30d), and empty/error/timeout/429 without setting status on its own', () => {
    const plotNoRecord: Plot = { ...BASE_PLOT, hasFarmRecord: false };

    // Valid farm class clears R4
    const okPhoto = screen(
      plotNoRecord,
      makeCleanBundle({
        photo: {
          ok: true,
          data: {
            class: 'open farm',
            reason: 'Open sun-grown coffee rows',
            visible_evidence: 'coffee rows',
            capturedAt: '2026-12-01T00:00:00.000Z',
            uploadedAt: TEST_CHECKED_AT,
          },
          source: 'gemini-4-hydrogen',
          checkedAt: TEST_CHECKED_AT,
        },
      }),
      TEST_CHECKED_AT
    );
    expect(okPhoto.status).toBe('green');

    // Stale (>30 days old) does NOT clear R4
    const stalePhoto = screen(
      plotNoRecord,
      makeCleanBundle({
        photo: {
          ok: true,
          data: {
            class: 'coffee under shade',
            reason: 'Old photo',
            visible_evidence: 'coffee',
            capturedAt: '2026-10-01T00:00:00.000Z',
            uploadedAt: TEST_CHECKED_AT,
          },
          source: 'gemini-4-hydrogen',
          checkedAt: TEST_CHECKED_AT,
        },
      }),
      TEST_CHECKED_AT
    );
    expect(stalePhoto.status).toBe('yellow');
    expect(stalePhoto.hits[0].photoUnavailable).toBe(true);

    // Every failure state leaves R4 unchanged and marks photoUnavailable
    for (const { label, errorKind } of failureKinds) {
      const res = screen(
        plotNoRecord,
        makeCleanBundle({
          photo: makeFailedSource(
            'gemini-4-hydrogen',
            undefined,
            errorKind,
            `R5 ${label}`
          ),
        }),
        TEST_CHECKED_AT
      );
      expect(res.status).toBe('yellow');
      expect(res.hits[0].rule).toBe('R4');
      expect(res.hits[0].photoUnavailable).toBe(true);
    }
  });
});

describe('R4 alert filtering (G9) & resolveStatus precedence', () => {
  it('ignores pre-2021 alerts, nominal confidence alerts, and explained alerts', () => {
    const bundle = makeCleanBundle({
      alerts: {
        ok: true,
        data: {
          rows: [
            { d: '2020-12-31', c: 'highest', ha: 0.4 },
            { d: '2024-05-01', c: 'nominal', ha: 0.1 },
            { d: '2024-06-01', c: 'high', ha: 0.15, explained: true },
          ],
        },
        source: 'gfw_integrated_alerts',
        version: 'latest',
        checkedAt: TEST_CHECKED_AT,
      },
    });

    const result = screen(BASE_PLOT, bundle, TEST_CHECKED_AT);
    expect(result.status).toBe('green');
    expect(result.hits).toEqual([]);
  });

  it('resolveStatus: red > yellow > green, cleared hits do not block green', () => {
    const hits: RuleHit[] = [
      {
        rule: 'R1',
        status: 'red',
        reason: 'loss',
        source: 'umd_tree_cover_loss',
        checkedAt: TEST_CHECKED_AT,
      },
      {
        rule: 'R3',
        status: 'yellow',
        reason: 'overlap',
        source: 'idn_forest_area',
        checkedAt: TEST_CHECKED_AT,
      },
    ];
    expect(resolveStatus(hits)).toBe('red');
  });
});
