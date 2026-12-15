import { NextResponse } from 'next/server';
import {
  FIXTURE_RECORDED_AT,
  getDeliveriesForPlot,
  getPlotById,
  loadDeliveries,
  loadExpectedScreens,
  loadLots,
  loadPlots,
} from '@/lib/fixtures';
import {
  evaluateLot,
  getPlotDeliverySummary,
  tryAddDelivery,
} from '@/lib/lots';
import { DeliveryRequestSchema, stripConfidence } from '@/lib/schemas';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshot = await loadWorkspaceSnapshot();
  const exampleLots = loadLots();
  const examplePlots = loadPlots();
  const exampleDeliveries = loadDeliveries();
  const exampleScreens = loadExpectedScreens();

  const mergedScreens = {
    ...exampleScreens,
    ...snapshot.screensByPlotId,
  };

  const realEvaluated = snapshot.lots.map((l) =>
    evaluateLot(
      {
        id: l.id,
        name: l.name,
        buyerLabel: l.buyerLabel,
        plotIds: l.plotIds,
        mock: true,
      },
      mergedScreens
    )
  );
  const exampleEvaluated = exampleLots.map((lot) => evaluateLot(lot, mergedScreens));

  const realStandardPlots = snapshot.plots.map((p) => ({
    id: p.id,
    name: p.name,
    farmId: p.farmId,
    farmName: p.farmName,
    areaHa: p.areaHa,
    geometry: p.geometry,
    mock: true as const,
    hasFarmRecord: p.hasFarmRecord,
    yieldCapKg: p.yieldCapKg,
  }));

  const realSummaries = realStandardPlots.map((plot) =>
    getPlotDeliverySummary(plot, snapshot.deliveries)
  );
  const exampleSummaries = examplePlots.map((plot) =>
    getPlotDeliverySummary(plot, exampleDeliveries)
  );

  const lotMetaById = Object.fromEntries([
    ...snapshot.lots.map((l) => [
      l.id,
      {
        crop: l.crop,
        hsCode: l.hsCode,
        cooperativeName: l.cooperativeName,
        exporterName: l.exporterName,
        shariaAkad: l.shariaAkad,
        isExample: l.isExample,
      },
    ]),
    ...exampleLots.map((l) => [
      l.id,
      {
        crop: 'coffee' as const,
        hsCode: '0901',
        cooperativeName: 'Example Fixture Coop',
        exporterName: 'PT Nusantara Origin Exports (Example)',
        shariaAkad: 'Akad Wakalah & Ijarah — Rp 0 Farmer Fee',
        isExample: true,
      },
    ]),
  ]);

  return NextResponse.json(
    stripConfidence({
      ok: true,
      mock: snapshot.source === 'fallback',
      lots: [...realEvaluated, ...exampleEvaluated],
      deliveries: [...snapshot.deliveries, ...exampleDeliveries],
      plotSummaries: [...realSummaries, ...exampleSummaries],
      screensByPlotId: mergedScreens,
      lotMetaById,
      checkedAt: new Date().toISOString().slice(0, 10),
    }),
    { status: 200 }
  );
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request body' },
      { status: 400 }
    );
  }

  const parsed = DeliveryRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues.map((issue) => issue.message).join('; '),
      },
      { status: 400 }
    );
  }

  const plot = getPlotById(parsed.data.plotId);
  if (!plot) {
    return NextResponse.json(
      { ok: false, error: `Plot "${parsed.data.plotId}" not found` },
      { status: 404 }
    );
  }

  const existingDeliveries = getDeliveriesForPlot(plot.id);
  const result = tryAddDelivery(
    plot,
    existingDeliveries,
    parsed.data.kg,
    parsed.data.deliveredAt
  );

  if (!result.ok) {
    return NextResponse.json(
      stripConfidence({
        ok: false,
        remainingKg: result.remainingKg,
        error: result.error,
      }),
      { status: 409 }
    );
  }

  const summary = getPlotDeliverySummary(plot, [
    ...existingDeliveries,
    result.delivery,
  ]);

  return NextResponse.json(
    stripConfidence({
      ok: true,
      delivery: result.delivery,
      remainingKg: result.remainingKg,
      summary,
    }),
    { status: 200 }
  );
}
