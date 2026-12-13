// Pure rule engine over SourceBundle. Normative rules live in docs/build/03-rules.md.

import type {
  Plot,
  PlotStatus,
  RuleHit,
  ScreenResult,
  SourceBundle,
  SourceResult,
} from './types';

function isUnavailable<T>(result: SourceResult<T>): boolean {
  return !result.ok || result.data === null;
}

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

  // R1: tree cover loss (full body implemented in T05)
  if (isUnavailable(bundle.loss)) {
    hits.push({
      rule: 'R1',
      status: 'yellow',
      reason: 'R1 source unavailable: tree cover loss',
      source: bundle.loss.source,
      version: bundle.loss.version,
      checkedAt: bundle.loss.checkedAt || checkedAt,
    });
  }

  // R2: 2020 baseline (full body implemented in T06)
  if (isUnavailable(bundle.baseline)) {
    hits.push({
      rule: 'R2',
      status: 'yellow',
      reason: 'R2 source unavailable: 2020 forest baseline',
      source: bundle.baseline.source,
      version: bundle.baseline.version,
      checkedAt: bundle.baseline.checkedAt || checkedAt,
    });
  }

  // R3: protected area or state forest (full body implemented in T07)
  if (
    isUnavailable(bundle.legal) ||
    !bundle.legal.data ||
    bundle.legal.data.rows.length === 0
  ) {
    hits.push({
      rule: 'R3',
      status: 'yellow',
      reason: 'R3 source unavailable: protected areas',
      source: bundle.legal.source,
      version: bundle.legal.version,
      checkedAt: bundle.legal.checkedAt || checkedAt,
    });
  }

  // R4 & R5: farm confirmation, alerts, and photo evidence (full bodies implemented in T08)
  if (isUnavailable(bundle.alerts)) {
    const r4Hit: RuleHit = {
      rule: 'R4',
      status: 'yellow',
      reason: 'R4 alerts unavailable',
      source: bundle.alerts.source,
      version: bundle.alerts.version,
      checkedAt: bundle.alerts.checkedAt || checkedAt,
    };
    if (bundle.photo && isUnavailable(bundle.photo)) {
      r4Hit.photoUnavailable = true;
    }
    hits.push(r4Hit);
  }

  return {
    plotId: plot.id,
    status: resolveStatus(hits),
    hits,
    checkedAt,
  };
}
