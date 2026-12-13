// R4: land use confirmation & integrated alerts. Normative rules live in docs/build/03-rules.md.

import type { R5Evaluation } from './r5';
import type { Plot, RuleHit, SourceBundle } from './types';

const ALERT_CUTOFF_DATE = '2021-01-01';
const ALERT_WINDOW = '2021-01-01 to latest';

export function evaluateR4(
  plot: Plot,
  bundle: SourceBundle,
  r5: R5Evaluation,
  r1AndR2Clean: boolean,
  checkedAt = new Date().toISOString()
): RuleHit | null {
  const { alerts } = bundle;
  const hitCheckedAt = alerts.checkedAt || checkedAt;

  if (!alerts.ok || !alerts.data) {
    const hit: RuleHit = {
      rule: 'R4',
      status: 'yellow',
      reason: 'R4 alerts unavailable',
      source: alerts.source,
      version: alerts.version,
      checkedAt: hitCheckedAt,
    };

    if (r5.unavailable) {
      hit.photoUnavailable = true;
      hit.photoReason = r5.message;
    } else if (r5.valid) {
      hit.photoClass = r5.photoClass;
      hit.photoReason = r5.reason;
      hit.photoCapturedAt = r5.capturedAt;
      if (!r5.isFarmClass) {
        hit.reason = 'R4 alerts unavailable; field photo does not show a farm';
      }
    }

    return hit;
  }

  const activeAlerts = alerts.data.rows.filter(
    (row) =>
      typeof row.d === 'string' &&
      row.d >= ALERT_CUTOFF_DATE &&
      (row.c === 'high' || row.c === 'highest') &&
      !row.explained
  );

  const alertHectares =
    activeAlerts.length > 0
      ? Number(
          activeAlerts
            .reduce(
              (sum, row) => sum + (Number.isFinite(row.ha) ? row.ha : 0),
              0
            )
            .toFixed(4)
        )
      : undefined;

  if (r5.valid && !r5.isFarmClass) {
    const reasons =
      activeAlerts.length > 0
        ? [
            'recent disturbance alert, unconfirmed',
            'field photo does not show a farm',
          ]
        : ['field photo does not show a farm'];

    return {
      rule: 'R4',
      status: 'yellow',
      reason: reasons.join('; '),
      source: r5.source || alerts.source,
      version: r5.version ?? alerts.version,
      checkedAt: r5.checkedAt || hitCheckedAt,
      window: ALERT_WINDOW,
      hectares: alertHectares,
      photoClass: r5.photoClass,
      photoReason: r5.reason,
      photoCapturedAt: r5.capturedAt,
    };
  }

  if (activeAlerts.length > 0) {
    const reason = plot.hasFarmRecord
      ? 'recent disturbance alert, unconfirmed'
      : 'recent disturbance alert, unconfirmed; land use not confirmed';

    const hit: RuleHit = {
      rule: 'R4',
      status: 'yellow',
      reason,
      source: alerts.source,
      version: alerts.version,
      checkedAt: hitCheckedAt,
      window: ALERT_WINDOW,
      hectares: alertHectares,
    };

    if (r5.unavailable) {
      hit.photoUnavailable = true;
      hit.photoReason = r5.message;
    } else if (r5.valid) {
      hit.photoClass = r5.photoClass;
      hit.photoReason = r5.reason;
      hit.photoCapturedAt = r5.capturedAt;
    }

    return hit;
  }

  if (!plot.hasFarmRecord) {
    if (r5.valid && r5.isFarmClass && r1AndR2Clean) {
      return {
        rule: 'R4',
        status: 'green',
        cleared: true,
        reason:
          'land use confirmed by field photo (a 2026 photo says nothing about the 2020 baseline)',
        source: r5.source,
        version: r5.version,
        checkedAt: r5.checkedAt || hitCheckedAt,
        window: ALERT_WINDOW,
        photoClass: r5.photoClass,
        photoReason: r5.reason,
        photoCapturedAt: r5.capturedAt,
      };
    }

    const hit: RuleHit = {
      rule: 'R4',
      status: 'yellow',
      reason: 'land use not confirmed',
      source: alerts.source,
      version: alerts.version,
      checkedAt: hitCheckedAt,
      window: ALERT_WINDOW,
    };

    if (r5.unavailable) {
      hit.photoUnavailable = true;
      hit.photoReason = r5.message;
    }

    return hit;
  }

  if (r5.unavailable) {
    return {
      rule: 'R4',
      status: 'green',
      reason: 'land use confirmed by farm record; photo check unavailable',
      source: alerts.source,
      version: alerts.version,
      checkedAt: hitCheckedAt,
      window: ALERT_WINDOW,
      photoUnavailable: true,
      photoReason: r5.message,
    };
  }

  return null;
}
