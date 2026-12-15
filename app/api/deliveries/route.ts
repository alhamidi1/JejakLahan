import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getPlotDeliverySummary, tryAddDelivery } from '@/lib/lots';
import { createSupabaseAdminClient, getAuthenticatedProfile } from '@/lib/supabase/server';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

const CreateDeliverySchema = z.object({
  plotId: z.string().trim().min(1),
  lotId: z.string().trim().min(1),
  farmerId: z.string().trim().optional(),
  kg: z.number().positive().finite(),
  beanForm: z.enum(['green_bean', 'parchment', 'dry_cocoa']).default('green_bean'),
});

export async function POST(request: Request) {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  if (!['collection_point', 'cooperative', 'exporter'].includes(profile.role)) {
    return NextResponse.json(
      { ok: false, error: 'Only collection point, cooperative, or exporter roles can log deliveries' },
      { status: 403 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = CreateDeliverySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues.map((i) => i.message).join('; ') },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const snapshot = await loadWorkspaceSnapshot();
  const realPlot = snapshot.plots.find((p) => p.id === input.plotId);
  if (!realPlot) {
    return NextResponse.json({ ok: false, error: `Plot "${input.plotId}" not found` }, { status: 404 });
  }

  const lot = snapshot.lots.find((l) => l.id === input.lotId);
  if (!lot) {
    return NextResponse.json({ ok: false, error: `Lot "${input.lotId}" not found` }, { status: 404 });
  }

  const plotDeliveries = snapshot.deliveries.filter((d) => d.plotId === realPlot.id);
  const standardPlot = {
    id: realPlot.id,
    name: realPlot.name,
    farmId: realPlot.farmId,
    farmName: realPlot.farmName,
    areaHa: realPlot.areaHa,
    geometry: realPlot.geometry,
    mock: true as const,
    hasFarmRecord: realPlot.hasFarmRecord,
    yieldCapKg: realPlot.yieldCapKg,
  };

  const summaryBefore = getPlotDeliverySummary(standardPlot, plotDeliveries);
  const check = tryAddDelivery(standardPlot, plotDeliveries, input.kg);

  if (!check.ok) {
    return NextResponse.json(
      {
        ok: false,
        overYieldCap: true,
        capKg: summaryBefore.capKg,
        deliveredKg: summaryBefore.deliveredKg,
        remainingKg: summaryBefore.remainingKg,
        error: check.error,
      },
      { status: 422 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Supabase server credentials missing' },
      { status: 500 }
    );
  }

  const deliveryId = `DEL-${Date.now().toString(36).toUpperCase()}`;
  const { error: insertErr } = await admin.from('deliveries').insert({
    id: deliveryId,
    lot_id: lot.id,
    plot_id: realPlot.id,
    farmer_id: input.farmerId ?? realPlot.farmerId,
    kg: input.kg,
    bean_form: input.beanForm,
    over_yield_cap: false,
    recorded_by: profile.fullName,
    is_visitor_demo: true,
    delivered_at: check.delivery.deliveredAt,
  });
  if (insertErr) {
    return NextResponse.json({ ok: false, error: insertErr.message }, { status: 500 });
  }

  if (!lot.plotIds.includes(realPlot.id)) {
    const nextPlotIds = [...lot.plotIds, realPlot.id];
    await admin.from('lots').update({ plot_ids: nextPlotIds }).eq('id', lot.id);
  }

  return NextResponse.json(
    {
      ok: true,
      delivery: {
        id: deliveryId,
        lotId: lot.id,
        plotId: realPlot.id,
        kg: input.kg,
        beanForm: input.beanForm,
        deliveredAt: check.delivery.deliveredAt,
      },
      remainingKg: check.remainingKg,
      capKg: summaryBefore.capKg,
    },
    { status: 201 }
  );
}
