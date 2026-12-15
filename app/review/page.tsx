import ReviewClient from '@/components/ReviewClient';
import { loadWorkspaceSnapshot } from '@/lib/supabase/store';

export const dynamic = 'force-dynamic';

export default async function ReviewPage() {
  const snapshot = await loadWorkspaceSnapshot();

  return (
    <ReviewClient
      plots={snapshot.plots}
      screensByPlotId={snapshot.screensByPlotId}
      reviews={snapshot.reviews}
    />
  );
}
