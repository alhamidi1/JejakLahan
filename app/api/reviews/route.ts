import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getStatusPresentation } from '@/lib/format/status';
import type { PlotStatus, RuleHit, ScreenResult } from '@/lib/rules/types';
import { createSupabaseAdminClient, getAuthenticatedProfile } from '@/lib/supabase/server';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

const ReviewDecisionSchema = z.object({
  plotId: z.string().trim().min(1),
  decision: z.enum(['cleared_to_green', 'confirmed_red', 'request_more_evidence']),
  note: z.string().trim().min(5).max(500),
  evidenceRef: z.string().trim().max(180).optional(),
});

export async function POST(request: Request) {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  if (!['reviewer', 'exporter'].includes(profile.role)) {
    return NextResponse.json(
      { ok: false, error: 'Only compliance reviewers or exporter officers can submit reviews' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = ReviewDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues.map((i) => i.message).join('; ') },
      { status: 400 }
    );
  }

  const { plotId, decision, note, evidenceRef } = parsed.data;
  const snapshot = await loadWorkspaceSnapshot();
  const currentScreen = snapshot.screensByPlotId[plotId];
  if (!currentScreen) {
    return NextResponse.json({ ok: false, error: `Plot "${plotId}" screening not found` }, { status: 404 });
  }

  // Hard governance invariant: Rule R1 post-2020 deforestation block cannot be cleared by human review.
  const hasR1Red = currentScreen.hits.some((h) => h.rule === 'R1' && h.status === 'red');
  if (hasR1Red && decision === 'cleared_to_green') {
    return NextResponse.json(
      {
        ok: false,
        error: `Governance block: ${plotId} triggered Rule R1 (post-2020 tree cover loss). No reviewer can override Rule R1.`,
      },
      { status: 403 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: 'Supabase config missing' }, { status: 500 });
  }

  const nowIso = new Date().toISOString();
  const { error: revErr } = await admin.from('reviews').insert({
    plot_id: plotId,
    reviewer_name: profile.fullName,
    decision,
    note,
    evidence_ref: evidenceRef || null,
    created_at: nowIso,
  });
  if (revErr) {
    return NextResponse.json({ ok: false, error: revErr.message }, { status: 500 });
  }

  const nextStatus: PlotStatus =
    decision === 'cleared_to_green'
      ? 'green'
      : decision === 'confirmed_red'
      ? 'red'
      : 'yellow';

  const updatedHits: RuleHit[] = currentScreen.hits.map((hit) => {
    if (decision === 'cleared_to_green' && hit.status === 'yellow') {
      return {
        ...hit,
        status: 'green',
        cleared: true,
        reason: `${hit.reason} — resolved by reviewer (${profile.fullName}): ${note}`,
        checkedAt: nowIso,
      };
    }
    if (decision === 'confirmed_red' && hit.status === 'yellow') {
      return {
        ...hit,
        status: 'red',
        reason: `Reviewer confirmed block (${profile.fullName}): ${note}`,
        checkedAt: nowIso,
      };
    }
    return hit;
  });

  const nextResult: ScreenResult = {
    plotId,
    status: nextStatus,
    hits: updatedHits,
    checkedAt: nowIso,
  };
  const presentation = getStatusPresentation(nextResult);

  await admin.from('screenings').insert({
    plot_id: plotId,
    status: nextStatus,
    headline_sentence: presentation.sentence,
    hits: updatedHits,
    sources: Array.from(new Set(updatedHits.map((h) => h.source))),
    mode: 'live',
    checked_at: nowIso,
  });

  return NextResponse.json({
    ok: true,
    plotId,
    status: nextStatus,
    headlineSentence: presentation.sentence,
    reviewedAt: nowIso,
  });
}
