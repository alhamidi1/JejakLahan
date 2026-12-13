// R2: 2020 forest baseline. Normative rules live in docs/build/03-rules.md.

import type { Plot, RuleHit, SourceBundle } from './types';

export const FOREST_CANOPY_PCT = 10;

export type BaselineState = 'forest' | 'not_forest' | 'unknown';

export interface R2Evaluation {
  baselineState: BaselineState;
  hit: RuleHit | null;
}

export function evaluateR2(
  plot: Plot,
  bundle: SourceBundle,
  checkedAt = new Date().toISOString()
): R2Evaluation {
  const { baseline } = bundle;
  const hitCheckedAt = baseline.checkedAt || checkedAt;

  if (
    !baseline.ok ||
    !baseline.data ||
    !Number.isFinite(baseline.data.treeCover2000Ha) ||
    !Number.isFinite(baseline.data.loss2001To2020Ha)
  ) {
    return {
      baselineState: 'unknown',
      hit: {
        rule: 'R2',
        status: 'yellow',
        reason: 'R2 source unavailable: 2020 forest baseline',
        source: baseline.source,
        version: baseline.version,
        checkedAt: hitCheckedAt,
      },
    };
  }

  const forest2020Ha =
    baseline.data.treeCover2000Ha - baseline.data.loss2001To2020Ha;
  const thresholdHa = Math.max(
    0.5,
    (FOREST_CANOPY_PCT / 100) * plot.areaHa
  );

  if (forest2020Ha < thresholdHa) {
    return {
      baselineState: 'not_forest',
      hit: {
        rule: 'R2',
        status: 'green',
        reason:
          'no 2020 forest inside the plot, so deforestation after the cutoff is not possible',
        source: baseline.source,
        version: baseline.version,
        checkedAt: hitCheckedAt,
        window: '2000-2020',
      },
    };
  }

  return {
    baselineState: 'forest',
    hit: null,
  };
}
