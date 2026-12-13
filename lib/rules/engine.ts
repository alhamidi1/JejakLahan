// Pure rule engine over SourceBundle. Normative rules live in docs/build/03-rules.md.

import { evaluateR1 } from './r1';
import { evaluateR2 } from './r2';
import { evaluateR3 } from './r3';
import { evaluateR4 } from './r4';
import { evaluateR5 } from './r5';
import type {
  Plot,
  PlotStatus,
  RuleHit,
  ScreenResult,
  SourceBundle,
} from './types';

export function resolveStatus(hits: RuleHit[]): PlotStatus {
  const active = hits.filter((hit) => !hit.cleared && hit.status !== 'green');

  if (active.some((hit) => hit.status === 'red')) {
    return 'red';
  }
  if (active.some((hit) => hit.status === 'yellow')) {
    return 'yellow';
  }
  return 'green';
}

export function screen(
  plot: Plot,
  bundle: SourceBundle,
  checkedAt = new Date().toISOString()
): ScreenResult {
  const hits: RuleHit[] = [];

  // R2 establishes the 2020 forest baseline needed by R1; emit hits in R1..R5 order.
  const r2Result = evaluateR2(plot, bundle, checkedAt);
  const r1Hit = evaluateR1(plot, bundle, r2Result.baselineState, checkedAt);
  if (r1Hit) {
    hits.push(r1Hit);
  }
  if (r2Result.hit) {
    hits.push(r2Result.hit);
  }

  const r3Hit = evaluateR3(plot, bundle, checkedAt);
  if (r3Hit) {
    hits.push(r3Hit);
  }

  const r5Result = evaluateR5(bundle.photo, checkedAt);
  const r1AndR2Clean =
    (!r1Hit || r1Hit.status === 'green') &&
    (!r2Result.hit || r2Result.hit.status === 'green');

  const r4Hit = evaluateR4(plot, bundle, r5Result, r1AndR2Clean, checkedAt);
  if (r4Hit) {
    hits.push(r4Hit);
  }

  return {
    plotId: plot.id,
    status: resolveStatus(hits),
    hits,
    checkedAt,
  };
}
