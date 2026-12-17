import CollectionClient from '@/components/CollectionClient';
import { requireRole } from '@/lib/supabase/server';
import { loadAuthenticatedFarmers, loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ farmerId?: string }>;
}) {
  const [{ farmerId }, , snapshot, farmers] = await Promise.all([
    searchParams,
    requireRole(['cooperative']),
    loadWorkspaceSnapshot(),
    loadAuthenticatedFarmers(),
  ]);

  return (
    <CollectionClient
      plots={snapshot.plots}
      screensByPlotId={snapshot.screensByPlotId}
      lots={snapshot.lots}
      deliveries={snapshot.deliveries}
      farmers={farmers}
      initialFarmerId={farmerId}
    />
  );
}
