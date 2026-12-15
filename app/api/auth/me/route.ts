import { NextResponse } from 'next/server';
import { getAuthenticatedProfile } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const profile = await getAuthenticatedProfile();
  return NextResponse.json({
    authenticated: Boolean(profile),
    profile,
  });
}
