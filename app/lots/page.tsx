import LotsClient from '@/components/LotsClient';
import { requireRole } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function LotsPage() {
  await requireRole(['exporter']);
  return <LotsClient />;
}
