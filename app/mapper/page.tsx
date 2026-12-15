import MapperClient from '@/components/MapperClient';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function MapperPage() {
  const snapshot = await loadWorkspaceSnapshot();

  return (
    <MapperClient
      farms={snapshot.farms}
      existingPlots={snapshot.plots}
      initialScreens={snapshot.screensByPlotId}
    />
  );
}
