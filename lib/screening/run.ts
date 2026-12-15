import { getEnvStatus } from '@/lib/env';
import { getStatusPresentation } from '@/lib/format/status';
import { computePolygonAreaHa } from '@/lib/geo/area';
import { screen } from '@/lib/rules/engine';
import type { GeoJsonGeometry, Plot, ScreenResult, SourceBundle } from '@/lib/rules/types';
import { stripConfidence } from '@/lib/schemas';
import { fetchGfwSourceBundle, GFW_DATASETS } from '@/lib/sources/gfw';

export function computeAreaHaFromGeometry(geometry: GeoJsonGeometry, fallbackAreaHa = 1.5): number {
  if (geometry.type === 'Polygon') {
    const ha = computePolygonAreaHa(geometry.coordinates[0] ?? []);
    return ha > 0 ? Number(ha.toFixed(4)) : fallbackAreaHa;
  }
  if (geometry.type === 'MultiPolygon') {
    const ha = geometry.coordinates.reduce(
      (sum, poly) => sum + computePolygonAreaHa(poly[0] ?? []),
      0
    );
    return ha > 0 ? Number(ha.toFixed(4)) : fallbackAreaHa;
  }
  return Number(Math.min(4, Math.max(0.1, fallbackAreaHa)).toFixed(4));
}

function buildUnconfirmedBundle(checkedAt: string): SourceBundle {
  const error = 'Live satellite screening did not run; plot flagged for manual review';
  return {
    loss: {
      ok: false,
      data: null,
      source: GFW_DATASETS.loss.dataset,
      version: GFW_DATASETS.loss.version,
      checkedAt,
      errorKind: 'empty',
      error,
    },
    baseline: {
      ok: false,
      data: null,
      source: GFW_DATASETS.baseline.dataset,
      version: GFW_DATASETS.baseline.version,
      checkedAt,
      errorKind: 'empty',
      error,
    },
    legal: {
      ok: false,
      data: null,
      source: 'wdpa_protected_areas / idn_forest_area',
      version: GFW_DATASETS.legal.version,
      checkedAt,
      errorKind: 'empty',
      error,
    },
    alerts: {
      ok: false,
      data: null,
      source: GFW_DATASETS.alerts.dataset,
      version: GFW_DATASETS.alerts.version,
      checkedAt,
      errorKind: 'empty',
      error,
    },
  };
}

export async function runPlotScreening(params: {
  plotId: string;
  plotName: string;
  farmId: string;
  farmName: string;
  geometry: GeoJsonGeometry;
  areaHa?: number;
  hasFarmRecord?: boolean;
}): Promise<{
  areaHa: number;
  result: ScreenResult;
  headlineSentence: string;
  mode: 'live' | 'cached';
}> {
  const areaHa = computeAreaHaFromGeometry(params.geometry, params.areaHa ?? 1.5);
  const plot: Plot = {
    id: params.plotId,
    name: params.plotName,
    farmId: params.farmId,
    farmName: params.farmName,
    areaHa,
    geometry: params.geometry,
    mock: true,
    hasFarmRecord: params.hasFarmRecord ?? true,
  };

  const env = getEnvStatus();
  let bundle: SourceBundle;
  let checkedAt: string;
  let mode: 'live' | 'cached' = env.mode;

  if (env.mode === 'live') {
    const gfw = await fetchGfwSourceBundle(plot);
    bundle = gfw.bundle;
    checkedAt = gfw.cachedAt;
  } else {
    checkedAt = new Date().toISOString();
    bundle = buildUnconfirmedBundle(checkedAt);
    mode = 'cached';
  }

  const rawResult = screen(plot, bundle, checkedAt);
  const result = stripConfidence(rawResult);
  const presentation = getStatusPresentation(result);

  return {
    areaHa,
    result,
    headlineSentence: presentation.sentence,
    mode,
  };
}
