// R1: deforestation after the cutoff. Normative rules live in docs/build/03-rules.md.

import type { BaselineState } from './r2';
import type { Plot, RuleHit, SourceBundle } from './types';

export function evaluateR1(
  _plot: Plot,
  bundle: SourceBundle,
  baselineState: BaselineState = 'forest',
  checkedAt = new Date().toISOString()
): RuleHit | null {
  const { loss } = bundle;
  const hitCheckedAt = loss.checkedAt || checkedAt;

  if (!loss.ok || !loss.data) {
    return {
      rule: 'R1',
      status: 'yellow',
      reason: 'R1 source unavailable: tree cover loss',
      source: loss.source,
      version: loss.version,
      checkedAt: hitCheckedAt,
    };
  }

  if (baselineState === 'not_forest' || baselineState !== 'forest') {
    return null;
  }

  const postCutoffRows = loss.data.rows.filter(
    (row) => Number.isFinite(row.yr) && Number.isFinite(row.ha) && row.yr >= 2021 && row.ha > 0
  );

  if (postCutoffRows.length === 0) {
    return null;
  }

  const hectares = Number(
    postCutoffRows.reduce((sum, row) => sum + row.ha, 0).toFixed(4)
  );
  const years = Array.from(new Set(postCutoffRows.map((row) => row.yr))).sort(
    (a, b) => a - b
  );

  return {
    rule: 'R1',
    status: 'red',
    reason: `post-2020 tree cover loss detected (${hectares} ha in ${years.join(', ')})`,
    source: loss.source,
    version: loss.version,
    checkedAt: hitCheckedAt,
    window: '2021-latest',
    hectares,
    years,
  };
}
