import { loadExpectedScreens, loadPlots } from '@/lib/fixtures';
import type { ScreenResult } from '@/lib/rules/types';
import { MapWorkspace } from './draw';

export const dynamic = 'force-dynamic';

interface MapPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function MapPage({ searchParams }: MapPageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const rawPlotParam = resolvedParams.plot;
  const requestedPlotId =
    typeof rawPlotParam === 'string'
      ? rawPlotParam
      : Array.isArray(rawPlotParam)
        ? rawPlotParam[0]
        : undefined;

  const plots = loadPlots();
  const expectedScreens = loadExpectedScreens();

  const initialScreens: Record<string, ScreenResult> = {};
  for (const [plotId, record] of Object.entries(expectedScreens)) {
    initialScreens[plotId] = {
      plotId: record.plotId,
      status: record.status,
      hits: record.hits,
      checkedAt: record.checkedAt,
    };
  }

  const matchedQueryPlotId =
    requestedPlotId && plots.some((plot) => plot.id === requestedPlotId)
      ? requestedPlotId
      : null;
  const defaultPlotId = plots.some((plot) => plot.id === 'P003')
    ? 'P003'
    : (plots[0]?.id ?? null);
  const initialSelectedPlotId = matchedQueryPlotId ?? defaultPlotId;
  const initialZoomToSelected = matchedQueryPlotId !== null;

  return (
    <MapWorkspace
      initialPlots={plots}
      initialScreens={initialScreens}
      initialSelectedPlotId={initialSelectedPlotId}
      initialZoomToSelected={initialZoomToSelected}
    />
  );
}
