import ReviewClient from '@/components/ReviewClient';
import { requireRole } from '@/lib/supabase/server';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function ReviewPage() {
  const [, snapshot] = await Promise.all([
    requireRole(['exporter']),
    loadWorkspaceSnapshot(),
  ]);

  return (
    <ReviewClient
      plots={snapshot.plots}
      screensByPlotId={snapshot.screensByPlotId}
      reviews={snapshot.reviews}
    />
  );
}
