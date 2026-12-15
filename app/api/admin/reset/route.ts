import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SEED_REAL_LOTS } from '@/lib/data/seed';
import { createSupabaseAdminClient, getAuthenticatedProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const ResetSchema = z.object({
  pin: z.string().trim().min(4),
});

export async function POST(request: Request) {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = ResetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'PIN is required' }, { status: 400 });
  }

  const expectedPin = process.env.PRESENTER_PIN?.trim() || '1812';
  if (parsed.data.pin !== expectedPin) {
    return NextResponse.json({ ok: false, error: 'Incorrect presenter PIN' }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: 'Supabase admin config missing' }, { status: 500 });
  }

  // Delete ONLY visitor demo records; preserve R01, R02, core coffee/cocoa plots & baseline lots.
  await admin.from('deliveries').delete().eq('is_visitor_demo', true);
  await admin.from('plots').delete().eq('is_visitor_demo', true);

  // Restore core lot plot_ids so lots never hold deleted visitor plot IDs
  for (const seedLot of SEED_REAL_LOTS) {
    await admin.from('lots').update({ plot_ids: seedLot.plotIds }).eq('id', seedLot.id);
  }

  return NextResponse.json({
    ok: true,
    message: 'Cleared booth visitor plots & deliveries while keeping core real plots intact.',
  });
}
