import { NextResponse } from 'next/server';
import { z } from 'zod';
import { generateQrSvg } from '@/lib/qr';
import { GeoJsonGeometrySchema, stripConfidence } from '@/lib/schemas';
import { runPlotScreening } from '@/lib/screening/run';
import { createSupabaseAdminClient, getAuthenticatedProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const MapperSubmitSchema = z.object({
  plotName: z.string().trim().min(2).max(120),
  farmerName: z.string().trim().min(2).max(120),
  farmerPhone: z.string().trim().max(40).optional(),
  crop: z.enum(['coffee', 'cocoa']),
  farmId: z.string().trim().min(2),
  plantingYear: z.number().int().min(1960).max(2026),
  consentSigned: z.boolean(),
  geometry: GeoJsonGeometrySchema,
  areaHa: z.number().positive().finite().optional(),
  photoData: z
    .object({
      class: z.string(),
      reason: z.string(),
      visible_evidence: z.string(),
    })
    .optional(),
});

export async function POST(request: Request) {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  if (!['mapper', 'exporter', 'cooperative'].includes(profile.role)) {
    return NextResponse.json(
      { ok: false, error: 'Only mapper, cooperative, or exporter roles can register plots' },
      { status: 403 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = MapperSubmitSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues.map((i) => i.message).join('; ') },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (!data.consentSigned) {
    return NextResponse.json(
      { ok: false, error: 'Farmer UU PDP consent must be confirmed before saving.' },
      { status: 400 }
    );
  }

  if (data.geometry.type === 'Point' && (data.areaHa ?? 1.5) > 4) {
    return NextResponse.json(
      { ok: false, error: 'Single-point GPS capture is only valid for plots up to 4 ha under EUDR.' },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Supabase server credentials are not configured' },
      { status: 500 }
    );
  }

  const { data: farmRow } = await admin
    .from('farms')
    .select('id, name, region, cooperative_name')
    .eq('id', data.farmId)
    .maybeSingle();

  const farmName = farmRow?.cooperative_name ?? 'Koperasi Kopi Kintamani';
  const region = farmRow?.region ?? 'Indonesia';

  const suffix = String(Math.floor(1000 + Math.random() * 8999));
  const farmerId = `F-${suffix}`;
  const plotId = `P-${suffix}`;

  const screening = await runPlotScreening({
    plotId,
    plotName: data.plotName,
    farmId: farmRow?.id ?? 'FARM-KINTAMANI',
    farmName,
    geometry: data.geometry,
    areaHa: data.areaHa,
    hasFarmRecord: true,
  });

  const nowIso = new Date().toISOString();

  const { error: farmerErr } = await admin.from('farmers').insert({
    id: farmerId,
    full_name: data.farmerName,
    phone: data.farmerPhone || null,
    farm_id: farmRow?.id ?? 'FARM-KINTAMANI',
    cooperative_name: farmName,
    consent_signed: true,
    consent_at: nowIso,
    consent_version: 'UU-PDP-v1',
    created_by: profile.id,
  });
  if (farmerErr) {
    return NextResponse.json({ ok: false, error: farmerErr.message }, { status: 500 });
  }

  const { error: plotErr } = await admin.from('plots').insert({
    id: plotId,
    name: data.plotName,
    farm_id: farmRow?.id ?? 'FARM-KINTAMANI',
    farm_name: farmName,
    farmer_id: farmerId,
    crop: data.crop,
    region,
    area_ha: screening.areaHa,
    planting_year: data.plantingYear,
    has_farm_record: true,
    yield_cap_kg: Math.round(screening.areaHa * 900),
    geometry: data.geometry,
    is_real: true,
    is_example: false,
    is_visitor_demo: true,
    mapped_by: profile.fullName,
  });
  if (plotErr) {
    return NextResponse.json({ ok: false, error: plotErr.message }, { status: 500 });
  }

  const { error: screenErr } = await admin.from('screenings').insert({
    plot_id: plotId,
    status: screening.result.status,
    headline_sentence: screening.headlineSentence,
    hits: screening.result.hits,
    sources: Array.from(new Set(screening.result.hits.map((h) => h.source))),
    mode: screening.mode,
    checked_at: screening.result.checkedAt,
  });
  if (screenErr) {
    return NextResponse.json({ ok: false, error: screenErr.message }, { status: 500 });
  }

  if (data.photoData) {
    await admin.from('photos').insert({
      plot_id: plotId,
      ai_class: data.photoData.class,
      ai_reason: data.photoData.reason,
      visible_evidence: data.photoData.visible_evidence,
      taken_at: nowIso,
    });
  }

  const qrSvg = generateQrSvg(farmerId, { size: 132, margin: 2 });

  return NextResponse.json(
    stripConfidence({
      ok: true,
      farmerId,
      plotId,
      areaHa: screening.areaHa,
      yieldCapKg: Math.round(screening.areaHa * 900),
      status: screening.result.status,
      headlineSentence: screening.headlineSentence,
      hits: screening.result.hits,
      qrSvg,
    }),
    { status: 201 }
  );
}
