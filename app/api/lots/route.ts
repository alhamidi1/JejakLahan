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

export const dynamic = 'force-dynamic';

export async function GET() {
  const lots = loadLots();
  const plots = loadPlots();
  const deliveries = loadDeliveries();
  const screens = loadExpectedScreens();

  const evaluatedLots = lots.map((lot) => evaluateLot(lot, screens));
  const plotSummaries = plots.map((plot) =>
    getPlotDeliverySummary(plot, deliveries)
  );

  return NextResponse.json(
    stripConfidence({
      ok: true,
      mock: true,
      lots: evaluatedLots,
      deliveries,
      plotSummaries,
      checkedAt: FIXTURE_RECORDED_AT,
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
