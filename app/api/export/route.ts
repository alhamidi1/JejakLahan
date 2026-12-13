import { NextResponse } from 'next/server';
import { getLotById, loadFarms, loadPlots } from '@/lib/fixtures';
import { buildLotExport, validateExportGeoJSON } from '@/lib/geo/export';
import { stripConfidence } from '@/lib/schemas';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lotId = searchParams.get('lotId')?.trim() ?? '';

  if (!lotId) {
    return NextResponse.json(
      { ok: false, error: 'Missing required query parameter: lotId' },
      { status: 400 }
    );
  }

  const lot = getLotById(lotId);
  if (!lot) {
    return NextResponse.json(
      { ok: false, error: `Lot "${lotId}" not found` },
      { status: 404 }
    );
  }

  const plots = loadPlots();
  const farms = loadFarms();

  try {
    const fc = buildLotExport(lot, plots, farms);
    const validation = validateExportGeoJSON(fc);
    if (!validation.valid) {
      return NextResponse.json(
        {
          ok: false,
          checksFailed: validation.checksFailed,
          error: validation.errors.map((e) => e.message).join('; '),
        },
        { status: 422 }
      );
    }

    const sanitized = stripConfidence(fc);
    return new NextResponse(JSON.stringify(sanitized, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/geo+json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${lot.id}.geojson"`,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Export geometry validation failed';
    return NextResponse.json({ ok: false, error: message }, { status: 422 });
  }
}
