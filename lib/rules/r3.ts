// R3: protected area or state forest. Normative rules live in docs/build/03-rules.md.

import type { Plot, RuleHit, SourceBundle } from './types';

function normalizeLabel(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function evaluateR3(
  _plot: Plot,
  bundle: SourceBundle,
  checkedAt = new Date().toISOString()
): RuleHit | null {
  const { legal } = bundle;
  const hitCheckedAt = legal.checkedAt || checkedAt;

  if (!legal.ok || !legal.data || legal.data.rows.length === 0) {
    return {
      rule: 'R3',
      status: 'yellow',
      reason: 'R3 source unavailable: protected areas',
      source: legal.source,
      version: legal.version,
      checkedAt: hitCheckedAt,
    };
  }

  const iucnCats: string[] = [];
  const stateForests: string[] = [];
  let overlapHa = 0;

  for (const row of legal.data.rows) {
    if (!Number.isFinite(row.ha) || row.ha <= 0) {
      continue;
    }

    const iucnCat = normalizeLabel(row.iucn_cat);
    const stateForest = normalizeLabel(row.state_forest);

    if (!iucnCat && !stateForest) {
      continue;
    }

    overlapHa += row.ha;

    if (iucnCat && !iucnCats.includes(iucnCat)) {
      iucnCats.push(iucnCat);
    }
    if (stateForest && !stateForests.includes(stateForest)) {
      stateForests.push(stateForest);
    }
  }

  if (iucnCats.length === 0 && stateForests.length === 0) {
    return null;
  }

  const parts = [
    ...iucnCats.map((cat) => `overlaps a protected area (IUCN category ${cat})`),
    ...stateForests.map(
      (cls) =>
        `inside state forest area (class ${cls}); the right to farm must be documented`
    ),
  ];

  return {
    rule: 'R3',
    status: 'yellow',
    reason: parts.join('; '),
    source: legal.source,
    version: legal.version,
    checkedAt: hitCheckedAt,
    hectares: Number(overlapHa.toFixed(4)),
  };
}
