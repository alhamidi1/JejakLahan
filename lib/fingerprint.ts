import { createHash } from 'node:crypto';
import type { Lot, PlotStatus, ScreenResult } from '@/lib/rules/types';
import type { LotStatus } from '@/lib/lots';
import { getStatusPresentation } from '@/lib/format/status';

export interface PassportPlotEvidence {
  plotId: string;
  status: PlotStatus;
  sentence: string;
  checkedAt: string;
  sources: string[];
}

/**
 * Public lot-level evidence payload for /passport/[lotId].
 * Never contains farmer polygon coordinates (PDP law, gotcha G10).
 */
export interface PassportEvidence {
  lotId: string;
  lotName: string;
  buyerLabel: string;
  status: LotStatus;
  passportUrl: string;
  plots: PassportPlotEvidence[];
  mock: true;
}

export interface FingerprintComparison {
  hash: string;
  changed: boolean;
  flagLabel: 'record changed' | 'unchanged';
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalize((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

function formatNamedSources(screen: ScreenResult): string[] {
  if (screen.hits.length === 0) {
    return ['umd_tree_cover_loss (v1.13)'];
  }
  const unique = new Set<string>();
  for (const hit of screen.hits) {
    const label = hit.version ? `${hit.source} (${hit.version})` : hit.source;
    unique.add(label);
  }
  return Array.from(unique);
}

export function buildPassportEvidence(
  lot: Lot | null | undefined,
  lotStatus: LotStatus,
  screens: ScreenResult[] | Record<string, ScreenResult>,
  appUrl: string
): PassportEvidence | null {
  if (!lot) {
    return null;
  }

  const byPlotId: Record<string, ScreenResult> = Array.isArray(screens)
    ? Object.fromEntries(screens.map((s) => [s.plotId, s]))
    : screens;

  const baseUrl = appUrl.replace(/\/+$/, '');
  const passportUrl = `${baseUrl}/passport/${encodeURIComponent(lot.id)}`;

  const plots: PassportPlotEvidence[] = lot.plotIds.map((plotId) => {
    const screen = byPlotId[plotId];
    if (!screen) {
      const missingScreen: ScreenResult = {
        plotId,
        status: 'yellow',
        hits: [
          {
            rule: 'R1',
            status: 'yellow',
            reason: 'plot screening record unavailable',
            source: 'umd_tree_cover_loss',
            version: 'v1.13',
            checkedAt: 'unrecorded',
          },
        ],
        checkedAt: 'unrecorded',
      };
      const presentation = getStatusPresentation(missingScreen);
      return {
        plotId,
        status: presentation.status,
        sentence: presentation.sentence,
        checkedAt: missingScreen.checkedAt,
        sources: formatNamedSources(missingScreen),
      };
    }

    const presentation = getStatusPresentation(screen);
    return {
      plotId,
      status: presentation.status,
      sentence: presentation.sentence,
      checkedAt: screen.checkedAt,
      sources: formatNamedSources(screen),
    };
  });

  return {
    lotId: lot.id,
    lotName: lot.name,
    buyerLabel: lot.buyerLabel,
    status: lotStatus,
    passportUrl,
    plots,
    mock: lot.mock,
  };
}

export function resolvePassportNotFound(): { found: false; message: 'lot not found' } {
  return {
    found: false,
    message: 'lot not found',
  };
}

export function computeLotFingerprint(evidence: PassportEvidence): string {
  const serialized = JSON.stringify(canonicalize(evidence));
  return createHash('sha256').update(serialized, 'utf8').digest('hex');
}

export function compareLotFingerprint(
  evidence: PassportEvidence,
  baselineHash: string
): FingerprintComparison {
  const hash = computeLotFingerprint(evidence);
  const changed = hash !== baselineHash;
  return {
    hash,
    changed,
    flagLabel: changed ? 'record changed' : 'unchanged',
  };
}
