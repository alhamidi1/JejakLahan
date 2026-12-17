import DashboardClient from '@/components/DashboardClient';
import { requireRole } from '@/lib/supabase/server';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const [profile, snapshot] = await Promise.all([
    requireRole(['exporter']),
    loadWorkspaceSnapshot(),
  ]);

  return (
    <DashboardClient
      initialPlots={snapshot.plots}
      initialScreens={snapshot.screensByPlotId}
      initialLots={snapshot.lots}
      initialDeliveries={snapshot.deliveries}
      userRoleLabel={`${profile.fullName} · ${profile.role.toUpperCase()}`}
    />
  );
}
