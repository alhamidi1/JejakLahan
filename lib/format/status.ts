import type { PlotStatus, RuleHit, RuleId, ScreenResult } from '@/lib/rules/types';

export interface StatusStyle {
  badgeLabel: string;
  symbol: string;
  colorHex: string;
  bgHex: string;
  borderHex: string;
  mapHex: string;
}

const STATUS_STYLE_MAP: Record<PlotStatus, StatusStyle> = {
  green: {
    badgeLabel: 'Screened',
    symbol: '✓',
    colorHex: '#155434',
    bgHex: '#e6f3ec',
    borderHex: '#9ac9b0',
    mapHex: '#1d8a52',
  },
  yellow: {
    badgeLabel: 'Review required',
    symbol: '!',
    colorHex: '#7a4b0b',
    bgHex: '#fbf2dc',
    borderHex: '#e4c17a',
    mapHex: '#d98a12',
  },
  red: {
    badgeLabel: 'Blocked',
    symbol: '×',
    colorHex: '#8d2420',
    bgHex: '#fae8e6',
    borderHex: '#e4a49f',
    mapHex: '#cf3a33',
  },
};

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
  symbol: string;
  colorHex: string;
  bgHex: string;
  borderHex: string;
  mapHex: string;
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
    symbol: style.symbol,
    colorHex: style.colorHex,
    bgHex: style.bgHex,
    borderHex: style.borderHex,
    mapHex: style.mapHex,
    sentence: buildStatusSentence(result),
    hitsFormatted,
  };
}
