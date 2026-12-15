import type { PlotStatus, RuleHit, RuleId, ScreenResult } from '@/lib/rules/types';

export interface StatusStyle {
  badgeLabel: string;
  badgeLabelId: string;
  displayLabel: string;
  displayLabelId: string;
  symbol: string;
  colorHex: string;
  bgHex: string;
  borderHex: string;
  mapHex: string;
  extrusionHex: string;
}

const STATUS_STYLE_MAP: Record<PlotStatus, StatusStyle> = {
  green: {
    badgeLabel: 'Screened',
    badgeLabelId: 'Terverifikasi',
    displayLabel: 'Ready',
    displayLabelId: 'Siap Ekspor',
    symbol: '✓',
    colorHex: '#4ADE80',
    bgHex: 'rgba(20, 83, 45, 0.35)',
    borderHex: 'rgba(74, 222, 128, 0.42)',
    mapHex: '#22C55E',
    extrusionHex: '#34D399',
  },
  yellow: {
    badgeLabel: 'Review required',
    badgeLabelId: 'Perlu Tinjauan',
    displayLabel: 'Needs a document or a field check',
    displayLabelId: 'Butuh dokumen atau cek lapangan',
    symbol: '!',
    colorHex: '#FBBF24',
    bgHex: 'rgba(120, 53, 15, 0.38)',
    borderHex: 'rgba(251, 191, 36, 0.45)',
    mapHex: '#F59E0B',
    extrusionHex: '#FBBF24',
  },
  red: {
    badgeLabel: 'Blocked',
    badgeLabelId: 'Diblokir',
    displayLabel: 'Blocked',
    displayLabelId: 'Diblokir',
    symbol: '×',
    colorHex: '#F87171',
    bgHex: 'rgba(127, 29, 29, 0.4)',
    borderHex: 'rgba(248, 113, 113, 0.45)',
    mapHex: '#EF4444',
    extrusionHex: '#F87171',
  },
};

export function getStatusStyle(status: PlotStatus): StatusStyle {
  return STATUS_STYLE_MAP[status];
}

export function isStatusReady(status: PlotStatus): boolean {
  return status === 'green';
}

export function isStatusReview(status: PlotStatus): boolean {
  return status === 'yellow';
}

export function isStatusBlocked(status: PlotStatus): boolean {
  return status === 'red';
}

export function getStatusLabelByLang(status: PlotStatus, lang: 'en' | 'id' = 'en'): string {
  const s = STATUS_STYLE_MAP[status];
  return lang === 'id' ? s.displayLabelId : s.displayLabel;
}

export interface FormattedRuleHit {
  rule: RuleId;
  status: PlotStatus;
  sentence: string;
  clearanceGuidance: string | null;
  source: string;
  version?: string;
  checkedAt: string;
  window?: string;
  hectares?: number;
  years?: number[];
  cleared: boolean;
}

export interface StatusPresentation {
  status: PlotStatus;
  badgeLabel: string;
  displayLabel: string;
  symbol: string;
  colorHex: string;
  bgHex: string;
  borderHex: string;
  mapHex: string;
  plainGloss: string;
  sentence: string;
  hitsFormatted: FormattedRuleHit[];
}

const DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatCheckDate(isoOrDate: string): string {
  const parsed = Date.parse(isoOrDate);
  if (Number.isNaN(parsed)) {
    return isoOrDate;
  }
  return DATE_FORMATTER.format(new Date(parsed));
}

function formatSourceName(source: string, version?: string): string {
  if (source === 'umd_tree_cover_loss') {
    return version
      ? `tree cover loss (Hansen/UMD GLAD ${version})`
      : 'tree cover loss (Hansen/UMD GLAD v1.13)';
  }
  if (source === 'umd_tree_cover_density_2000') {
    return version
      ? `2000 tree-cover density (Hansen/UMD ${version})`
      : '2000 tree-cover density (Hansen/UMD v1.6)';
  }
  if (source === 'gfw_integrated_alerts') {
    return version
      ? `integrated disturbance alerts (GFW ${version})`
      : 'integrated disturbance alerts (GFW)';
  }
  return version ? `${source} (${version})` : source;
}

export function getClearanceGuidance(hit: RuleHit): string | null {
  if (hit.cleared || hit.status !== 'yellow') {
    return null;
  }

  const reasonLower = hit.reason.toLowerCase();
  if (
    reasonLower.includes('unavailable') ||
    reasonLower.includes('error') ||
    reasonLower.includes('timeout')
  ) {
    return 'Source unavailable: re-run screening when the dataset recovers. A missing source is never treated as a pass.';
  }

  if (hit.rule === 'R3') {
    return 'Document the right to farm (e.g. land title, SKT, or social forestry permit) to resolve this legal-status review.';
  }

  if (hit.rule === 'R4') {
    if (reasonLower.includes('alert')) {
      return 'Attach a verified field photo or delivery record explaining the disturbance alert. Note that a 2026 photo says nothing about the 2020 baseline and cannot clear R1 or R2.';
    }
    if (reasonLower.includes('does not show a farm')) {
      return 'Provide a field photo showing cultivated farm land (coffee under shade, cocoa under shade, or open farm) or a delivery record. Note that a 2026 photo says nothing about the 2020 baseline.';
    }
    return 'Confirm cultivated farm land use with a field photo (captured within 30 days) or a delivery record. Note that a 2026 photo says nothing about the 2020 baseline.';
  }

  return 'Resolve the flagged review condition and re-run screening.';
}

export function formatHitSentence(hit: RuleHit): string {
  const sourceLabel = formatSourceName(hit.source, hit.version);
  const dateLabel = formatCheckDate(hit.checkedAt);
  const details: string[] = [];

  if (hit.window) {
    details.push(`window ${hit.window}`);
  }
  if (typeof hit.hectares === 'number') {
    details.push(`${hit.hectares} ha`);
  }
  if (hit.years && hit.years.length > 0) {
    details.push(`years ${hit.years.join(', ')}`);
  }
  if (hit.photoClass) {
    const photoParts = [`photo class "${hit.photoClass}"`];
    if (hit.photoCapturedAt) {
      photoParts.push(`captured ${formatCheckDate(hit.photoCapturedAt)}`);
    }
    details.push(photoParts.join(', '));
  }
  if (hit.photoUnavailable) {
    details.push('photo check unavailable');
  }
  if (hit.cleared) {
    details.push('cleared');
  }

  const detailSuffix = details.length > 0 ? ` [${details.join('; ')}]` : '';
  return `${hit.rule}: ${hit.reason}${detailSuffix} in ${sourceLabel}, checked ${dateLabel}.`;
}

function buildStatusSentence(result: ScreenResult): string {
  const dateLabel = formatCheckDate(result.checkedAt);

  if (result.status === 'red') {
    const redHits = result.hits.filter((h) => !h.cleared && h.status === 'red');
    const primary = redHits[0] ?? result.hits[0];
    if (!primary) {
      return `Blocked: deforestation cutoff rule triggered in tree cover loss (Hansen/UMD GLAD v1.13), checked ${dateLabel}.`;
    }
    const sourceLabel = formatSourceName(primary.source, primary.version);
    const metrics: string[] = [];
    if (typeof primary.hectares === 'number' && !primary.reason.includes(String(primary.hectares))) {
      metrics.push(`${primary.hectares} ha`);
    }
    if (
      primary.years &&
      primary.years.length > 0 &&
      !primary.years.every((yr) => primary.reason.includes(String(yr)))
    ) {
      metrics.push(`in ${primary.years.join(', ')}`);
    }
    const metricSuffix = metrics.length > 0 ? ` (${metrics.join(' ')})` : '';
    const hitDate = formatCheckDate(primary.checkedAt || result.checkedAt);
    return `Blocked (${primary.rule}): ${primary.reason}${metricSuffix} in ${sourceLabel}, checked ${hitDate}.`;
  }

  if (result.status === 'yellow') {
    const yellowHits = result.hits.filter((h) => !h.cleared && h.status === 'yellow');
    const active = yellowHits.length > 0 ? yellowHits : result.hits;
    if (active.length === 0) {
      return `Review required: incomplete screening evidence, checked ${dateLabel}.`;
    }
    const rules = active.map((h) => h.rule).join(', ');
    const reasons = active.map((h) => h.reason).join('; ');
    const sources = Array.from(new Set(active.map((h) => formatSourceName(h.source, h.version)))).join(', ');
    return `Review required (${rules}): ${reasons} (${sources}), checked ${dateLabel}.`;
  }

  // Green status: never emit "deforestation-free"
  const greenHit = result.hits.find((h) => h.status === 'green' && !h.cleared);
  const clearedR4 = result.hits.find((h) => h.rule === 'R4' && h.cleared);

  if (greenHit) {
    const sourceLabel = formatSourceName(greenHit.source, greenHit.version);
    const hitDate = formatCheckDate(greenHit.checkedAt || result.checkedAt);
    return `Screened: no deforestation detected — ${greenHit.reason} in ${sourceLabel}, checked ${hitDate}.`;
  }

  if (clearedR4) {
    const sourceLabel = formatSourceName('umd_tree_cover_loss', 'v1.13');
    return `Screened: no deforestation detected in ${sourceLabel} (land use confirmed by field photo; a 2026 photo says nothing about the 2020 baseline), checked ${dateLabel}.`;
  }

  return `Screened: no deforestation detected in tree cover loss (Hansen/UMD GLAD v1.13), checked ${dateLabel}.`;
}

function isUnavailableHitReason(hit: RuleHit): boolean {
  const lower = hit.reason.toLowerCase();
  return (
    Boolean(hit.photoUnavailable) ||
    lower.includes('unavailable') ||
    lower.includes('error') ||
    lower.includes('timeout')
  );
}

const PLAIN_RULE_LABELS: Record<RuleId, string> = {
  R1: 'Rule 1: forest loss after 2020',
  R2: 'Rule 2: forest in 2020',
  R3: 'Rule 3: legal right to farm',
  R4: 'Rule 4: farm record and alerts',
  R5: 'Rule 5: field photo',
};

export function formatRulePlainLabel(rule: RuleId): string {
  return PLAIN_RULE_LABELS[rule];
}

export function formatClearancePlainGuidance(hit: RuleHit): string | null {
  if (hit.cleared || hit.status !== 'yellow') {
    return null;
  }

  if (isUnavailableHitReason(hit)) {
    if (hit.rule === 'R3') {
      return 'Protected-area overlap is not checked in this demo. A missing source is never counted as a pass.';
    }
    return 'A data source was down. Re-run the check when it is back. A missing source is never counted as a pass.';
  }

  if (hit.rule === 'R3') {
    return 'Upload proof of the right to farm (land title, SKT, or social forestry permit).';
  }

  if (hit.rule === 'R4') {
    return 'Add a field photo or a delivery record that explains the alert. A 2026 photo cannot prove what the plot looked like in 2020, so it will not clear a forest-loss block.';
  }

  return 'Resolve the flagged issue and re-run the check.';
}

function buildPlainGloss(result: ScreenResult): string {
  if (result.status === 'red') {
    const redHits = result.hits.filter((h) => !h.cleared && h.status === 'red');
    const primary = redHits[0] ?? result.hits[0];
    if (primary && typeof primary.hectares === 'number' && primary.years && primary.years.length > 0) {
      return `This plot is blocked: satellite data shows ${primary.hectares} ha of forest loss in ${primary.years.join(', ')}, after the 2020 cut-off.`;
    }
    return 'This plot is blocked: satellite data shows forest loss after the 2020 cut-off.';
  }

  if (result.status === 'yellow') {
    const yellowHits = result.hits.filter((h) => !h.cleared && h.status === 'yellow');
    const active = yellowHits.length > 0 ? yellowHits : result.hits;
    const hasNonUnavailableR3 = active.some((h) => h.rule === 'R3' && !isUnavailableHitReason(h));
    const hasR4 = active.some((h) => h.rule === 'R4' && !isUnavailableHitReason(h));
    const unavailableHits = active.filter(isUnavailableHitReason);

    if (hasNonUnavailableR3 && hasR4) {
      return 'This plot needs one document and one field check: it overlaps state forest land, so the right to farm must be proven, and a recent disturbance alert is unconfirmed.';
    }
    if (unavailableHits.length > 0 && unavailableHits.every((h) => h.rule === 'R3') && active.length === unavailableHits.length) {
      return 'This plot needs a manual check: protected-area overlap is not checked in this demo, and a missing source is never counted as a pass.';
    }
    if (unavailableHits.length > 0) {
      return 'This plot needs a manual check: a data source was not reachable, and a missing source is never counted as a pass.';
    }
    if (hasNonUnavailableR3) {
      return 'This plot needs one document: it overlaps a protected area or state forest, so the right to farm must be proven.';
    }
    if (hasR4) {
      return 'This plot needs one field check: a recent disturbance alert or missing farm record needs confirmation.';
    }
    return 'This plot needs a document or a field check before it can be exported.';
  }

  const r2Green = result.hits.some((h) => h.rule === 'R2' && h.status === 'green' && !h.cleared);
  if (r2Green) {
    return 'This plot is ready: it had no forest in 2020, so forest loss after the cut-off is not possible here.';
  }
  return 'This plot is ready: satellite data shows no forest loss after the 2020 cut-off.';
}

export function getStatusPresentation(result: ScreenResult): StatusPresentation {
  const style = STATUS_STYLE_MAP[result.status];

  const hitsFormatted: FormattedRuleHit[] = result.hits.map((hit) => ({
    rule: hit.rule,
    status: hit.status,
    sentence: formatHitSentence(hit),
    clearanceGuidance: getClearanceGuidance(hit),
    source: hit.source,
    version: hit.version,
    checkedAt: hit.checkedAt,
    window: hit.window,
    hectares: hit.hectares,
    years: hit.years,
    cleared: Boolean(hit.cleared),
  }));

  return {
    status: result.status,
    badgeLabel: style.badgeLabel,
    displayLabel: style.displayLabel,
    symbol: style.symbol,
    colorHex: style.colorHex,
    bgHex: style.bgHex,
    borderHex: style.borderHex,
    mapHex: style.mapHex,
    plainGloss: buildPlainGloss(result),
    sentence: buildStatusSentence(result),
    hitsFormatted,
  };
}
