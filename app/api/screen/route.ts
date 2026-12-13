import { NextResponse } from 'next/server';
import { getEnvStatus } from '@/lib/env';
import {
  FIXTURE_RECORDED_AT,
  getPlotById,
  loadSourceCacheRecord,
} from '@/lib/fixtures';
import { computePolygonAreaHa } from '@/lib/geo/area';
import { screen } from '@/lib/rules/engine';
import type { GeoJsonGeometry, Plot, SourceBundle } from '@/lib/rules/types';
import {
  ScreenRequestSchema,
  ScreenResponseSchema,
  stripConfidence,
} from '@/lib/schemas';
import { fetchGfwSourceBundle, GFW_DATASETS } from '@/lib/sources/gfw';

export const dynamic = 'force-dynamic';

function computeGeometryAreaHa(geometry: GeoJsonGeometry, fallback = 1): number {
  if (geometry.type === 'Polygon') {
    const ha = computePolygonAreaHa(geometry.coordinates[0] ?? []);
    return ha > 0 ? Number(ha.toFixed(4)) : fallback;
  }
  if (geometry.type === 'MultiPolygon') {
    const ha = geometry.coordinates.reduce(
      (sum, poly) => sum + computePolygonAreaHa(poly[0] ?? []),
      0
    );
    return ha > 0 ? Number(ha.toFixed(4)) : fallback;
  }
  return fallback;
}

function buildUnconfirmedDrawnBundle(checkedAt: string): SourceBundle {
  const error =
    'No cached satellite check for drawn plot; live screening required';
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

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body' },
      { status: 400 }
    );
  }

  const parsed = ScreenRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues.map((issue) => issue.message).join('; '),
      },
      { status: 400 }
    );
  }

  const req = parsed.data;
  const rawName =
    rawBody &&
    typeof rawBody === 'object' &&
    typeof (rawBody as { name?: unknown }).name === 'string' &&
    (rawBody as { name: string }).name.trim().length > 0
      ? (rawBody as { name: string }).name.trim()
      : undefined;

  const fixturePlot = req.plotId ? getPlotById(req.plotId) : undefined;
  if (req.plotId && !fixturePlot && !req.geometry) {
    return NextResponse.json(
      { error: `Plot "${req.plotId}" not found` },
      { status: 404 }
    );
  }

  const geometry = req.geometry ?? fixturePlot!.geometry;
  const plot: Plot = fixturePlot
    ? {
        ...fixturePlot,
        name: req.plotName ?? rawName ?? fixturePlot.name,
        geometry,
        areaHa:
          req.areaHa ??
          (req.geometry
            ? computeGeometryAreaHa(req.geometry, fixturePlot.areaHa)
            : fixturePlot.areaHa),
        hasFarmRecord: req.hasFarmRecord ?? fixturePlot.hasFarmRecord,
      }
    : {
        id: req.plotId ?? 'PLOT-DRAWN',
        name: req.plotName ?? rawName ?? 'Drawn plot (mock)',
        farmId: 'DRAWN',
        farmName: 'Field drawn plot',
        areaHa: req.areaHa ?? computeGeometryAreaHa(geometry, 1),
        geometry,
        mock: true,
        hasFarmRecord: req.hasFarmRecord ?? false,
      };

  const env = getEnvStatus();
  const effectiveMode: 'live' | 'cached' = req.mode ?? env.mode;

  if (effectiveMode === 'cached') {
    const cachedRecord = fixturePlot
      ? loadSourceCacheRecord(fixturePlot.id)
      : undefined;
    const bundle = cachedRecord
      ? cachedRecord.bundle
      : buildUnconfirmedDrawnBundle(FIXTURE_RECORDED_AT);
    const checkedAt = cachedRecord?.recordedAt ?? FIXTURE_RECORDED_AT;
    const result = screen(plot, bundle, checkedAt);

    const payload = ScreenResponseSchema.parse(
      stripConfidence({
        plotId: result.plotId,
        status: result.status,
        hits: result.hits,
        checkedAt: result.checkedAt,
        mode: 'cached' as const,
        cached: true,
        mock: true,
        ...(plot.sbtnCited ? { sbtnCited: plot.sbtnCited } : {}),
      })
    );

    return NextResponse.json(payload, { status: 200 });
  }

  const gfwOutput = await fetchGfwSourceBundle(plot);
  const result = screen(plot, gfwOutput.bundle, gfwOutput.cachedAt);

  const payload = ScreenResponseSchema.parse(
    stripConfidence({
      plotId: result.plotId,
      status: result.status,
      hits: result.hits,
      checkedAt: result.checkedAt,
      mode: 'live' as const,
      cached: gfwOutput.cached,
      mock: Boolean(fixturePlot),
      ...(plot.sbtnCited ? { sbtnCited: plot.sbtnCited } : {}),
    })
  );

  return NextResponse.json(payload, { status: 200 });
}
