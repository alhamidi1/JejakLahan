import { NextResponse } from 'next/server';
import { z } from 'zod';
import { GeoJsonGeometrySchema, stripConfidence } from '@/lib/schemas';
import { runPlotScreening } from '@/lib/screening/run';
import { createSupabaseAdminClient, getAuthenticatedProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const BulkPlotItemSchema = z.object({
  plotName: z.string().trim().min(1).max(120),
  farmerName: z.string().trim().min(1).max(120).default('Registered Smallholder'),
  crop: z.enum(['coffee', 'cocoa']).default('coffee'),
  farmId: z.string().trim().default('FARM-KINTAMANI'),
  areaHa: z.number().positive().max(1000).optional(),
  geometry: GeoJsonGeometrySchema,
});

const BulkUploadSchema = z.object({
  plots: z.array(BulkPlotItemSchema).min(1).max(15),
});

export async function POST(request: Request) {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  if (!['exporter', 'cooperative'].includes(profile.role)) {
    return NextResponse.json(
      { ok: false, error: 'Only exporter or cooperative roles can bulk-import plots' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = BulkUploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues.map((i) => i.message).join('; ') },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Supabase server credentials missing' },
      { status: 500 }
    );
  }

  const results: Array<{ plotId: string; plotName: string; status: string; areaHa: number }> = [];

  for (const item of parsed.data.plots) {
    const suffix = String(Math.floor(1000 + Math.random() * 8999));
    const farmerId = `F-B${suffix}`;
    const plotId = `B-${suffix}`;
    const farmName = item.crop === 'cocoa' ? 'Koperasi Kakao Luwu' : 'Koperasi Kopi Kintamani';
    const farmId = item.crop === 'cocoa' ? 'FARM-LUWU' : item.farmId;

    const screened = await runPlotScreening({
      plotId,
      plotName: item.plotName,
      farmId,
      farmName,
      geometry: item.geometry,
      areaHa: item.areaHa,
      hasFarmRecord: true,
    });

    await admin.from('farmers').insert({
      id: farmerId,
      full_name: item.farmerName,
      farm_id: farmId,
      cooperative_name: farmName,
      consent_signed: true,
      consent_at: new Date().toISOString(),
      consent_version: 'UU-PDP-v1',
      created_by: profile.id,
    });

    await admin.from('plots').insert({
      id: plotId,
      name: item.plotName,
      farm_id: farmId,
      farm_name: farmName,
      farmer_id: farmerId,
      crop: item.crop,
      region: item.crop === 'cocoa' ? 'Luwu, South Sulawesi' : 'Bangli, Bali',
      area_ha: screened.areaHa,
      planting_year: 2018,
      has_farm_record: true,
      yield_cap_kg: Math.round(screened.areaHa * 900),
      geometry: item.geometry,
      is_real: true,
      is_example: false,
      is_visitor_demo: true,
      mapped_by: `${profile.fullName} (Bulk Import)`,
    });

    await admin.from('screenings').insert({
      plot_id: plotId,
      status: screened.result.status,
      headline_sentence: screened.headlineSentence,
      hits: screened.result.hits,
      sources: Array.from(new Set(screened.result.hits.map((h) => h.source))),
      mode: screened.mode,
      checked_at: screened.result.checkedAt,
    });

    results.push({
      plotId,
      plotName: item.plotName,
      status: screened.result.status,
      areaHa: screened.areaHa,
    });
  }

  return NextResponse.json(
    stripConfidence({
      ok: true,
      importedCount: results.length,
      results,
    }),
    { status: 201 }
  );
}
