import DashboardClient from '@/components/DashboardClient';
import { getAuthenticatedProfile } from '@/lib/supabase/server';
import { loadAuthenticatedFarmers, loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const [profile, snapshot, farmers] = await Promise.all([
    getAuthenticatedProfile(),
    loadWorkspaceSnapshot(),
    loadAuthenticatedFarmers(),
  ]);

  return (
    <DashboardClient
      initialPlots={snapshot.plots}
      initialScreens={snapshot.screensByPlotId}
      initialLots={snapshot.lots}
      initialDeliveries={snapshot.deliveries}
      initialFarmers={farmers}
      initialTab={tab}
      userRoleLabel={profile ? `${profile.fullName} · ${profile.role.toUpperCase()}` : 'Exporter Desk'}
    />
  );
}
