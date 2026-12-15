import ExploreClient from '@/components/ExploreClient';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ plot?: string }>;
}) {
  const { plot } = await searchParams;
  const snapshot = await loadWorkspaceSnapshot();

  return (
    <ExploreClient
      plots={snapshot.plots}
      initialScreens={snapshot.screensByPlotId}
      initialPlotId={plot}
    />
  );
}
