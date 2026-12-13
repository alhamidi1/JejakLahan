import { NextResponse } from 'next/server';
import { DiagResponseSchema, stripConfidence } from '@/lib/schemas';
import { getDiagReport } from '@/lib/sources/diag';

export const dynamic = 'force-dynamic';

export async function GET() {
  const report = await getDiagReport();
  const validated = DiagResponseSchema.parse(stripConfidence(report));
  return NextResponse.json(validated, { status: 200 });
}
