import CooperativeClient from '@/components/CooperativeClient';
import { requireRole } from '@/lib/supabase/server';
import { loadAuthenticatedFarmers, loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function CooperativePage() {
  const [profile, snapshot, farmers] = await Promise.all([
    requireRole(['cooperative']),
    loadWorkspaceSnapshot(),
    loadAuthenticatedFarmers(),
  ]);

  return (
    <CooperativeClient
      farmers={farmers}
      plots={snapshot.plots}
      screensByPlotId={snapshot.screensByPlotId}
      deliveries={snapshot.deliveries}
      lots={snapshot.lots}
      userRoleLabel={`${profile.fullName} · ${profile.orgName}`}
    />
  );
}
