import MapperClient from '@/components/MapperClient';
import { requireRole } from '@/lib/supabase/server';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function MapperPage() {
  const [, snapshot] = await Promise.all([
    requireRole(['mapper']),
    loadWorkspaceSnapshot(),
  ]);

  return (
    <MapperClient
      farms={snapshot.farms}
      existingPlots={snapshot.plots}
      initialScreens={snapshot.screensByPlotId}
    />
  );
}
