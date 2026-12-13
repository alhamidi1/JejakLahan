import { NextResponse } from 'next/server';
import { getEnvStatus } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  const env = getEnvStatus();

  return NextResponse.json({
    ok: env.missing.length === 0,
    mode: env.mode,
    missing: env.missing,
    missingSources: env.missingSources,
    checkedAt: new Date().toISOString(),
  });
}
