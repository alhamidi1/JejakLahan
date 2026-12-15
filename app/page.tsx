import LandingClient from '@/components/LandingClient';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const snapshot = await loadWorkspaceSnapshot();

  return (
    <LandingClient
      plots={snapshot.plots}
      screensByPlotId={snapshot.screensByPlotId}
      lots={snapshot.lots}
    />
  );
}
