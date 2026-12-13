import type { Delivery, Lot, Plot, PlotStatus, ScreenResult } from '@/lib/rules/types';
import { getStatusPresentation } from '@/lib/format/status';

export type LotStatus = 'READY' | 'BLOCKED';

export interface BlockingPlotInfo {
  plotId: string;
  status: PlotStatus;
  reason: string;
}

export interface LotEvaluation {
  lot: Lot;
  status: LotStatus;
  blockingPlots: BlockingPlotInfo[];
  plotCount: number;
  greenCount: number;
  yellowCount: number;
  redCount: number;
}

export interface PlotDeliverySummary {
  plotId: string;
  plotName: string;
  areaHa: number;
  capKg: number;
  deliveredKg: number;
  remainingKg: number;
  utilizationPct: number;
}

export type AddDeliveryResult =
  | {
      ok: true;
      delivery: Delivery;
      remainingKg: number;
    }
  | {
      ok: false;
      remainingKg: number;
      error: string;
    };

function roundKg(val: number): number {
  return Math.round(val * 100) / 100;
}

export function evaluateLot(
  lot: Lot,
  screensByPlotId: Record<string, ScreenResult>
): LotEvaluation {
  const blockingPlots: BlockingPlotInfo[] = [];
  let greenCount = 0;
  let yellowCount = 0;
  let redCount = 0;

  for (const plotId of lot.plotIds) {
    const screen = screensByPlotId[plotId];
    if (!screen) {
      yellowCount += 1;
      blockingPlots.push({
        plotId,
        status: 'yellow',
        reason: 'Plot screening record is missing; screening required before export.',
      });
      continue;
    }

    if (screen.status === 'green') {
      greenCount += 1;
      continue;
    }

    if (screen.status === 'red') {
      redCount += 1;
    } else {
      yellowCount += 1;
    }

    const presentation = getStatusPresentation(screen);
    blockingPlots.push({
      plotId,
      status: screen.status,
      reason: presentation.sentence,
    });
  }

  const plotCount = lot.plotIds.length;
  const status: LotStatus =
    plotCount >= 1 && greenCount === plotCount && blockingPlots.length === 0
      ? 'READY'
      : 'BLOCKED';

  return {
    lot,
    status,
    blockingPlots,
    plotCount,
    greenCount,
    yellowCount,
    redCount,
  };
}

export function removePlotFromLot(lot: Lot, plotId: string): Lot {
  return {
    ...lot,
    plotIds: lot.plotIds.filter((id) => id !== plotId),
  };
}

export function getPlotDeliverySummary(
  plot: Plot,
  deliveries: Delivery[]
): PlotDeliverySummary {
  const capKg = plot.yieldCapKg ?? Math.round(plot.areaHa * 900);
  const deliveredKg = roundKg(
    deliveries
      .filter((delivery) => delivery.plotId === plot.id)
      .reduce((sum, delivery) => sum + delivery.kg, 0)
  );
  const remainingKg = Math.max(0, roundKg(capKg - deliveredKg));
  const utilizationPct =
    capKg > 0 ? Math.round((deliveredKg / capKg) * 1000) / 10 : 0;

  return {
    plotId: plot.id,
    plotName: plot.name,
    areaHa: plot.areaHa,
    capKg,
    deliveredKg,
    remainingKg,
    utilizationPct,
  };
}

export function tryAddDelivery(
  plot: Plot,
  existingDeliveries: Delivery[],
  kg: number,
  deliveredAt?: string
): AddDeliveryResult {
  const summary = getPlotDeliverySummary(plot, existingDeliveries);

  if (!Number.isFinite(kg) || kg <= 0) {
    return {
      ok: false,
      remainingKg: summary.remainingKg,
      error: `Delivery of ${kg} kg refused: exceeds yield cap; ${summary.remainingKg} kg remaining.`,
    };
  }

  if (summary.deliveredKg + kg > summary.capKg) {
    return {
      ok: false,
      remainingKg: summary.remainingKg,
      error: `Delivery of ${kg} kg refused: exceeds yield cap; ${summary.remainingKg} kg remaining.`,
    };
  }

  const timestamp = deliveredAt ?? new Date().toISOString();
  const nextRemaining = Math.max(0, roundKg(summary.remainingKg - kg));
  const delivery: Delivery = {
    id: `DEL-${plot.id}-${existingDeliveries.length + 1}`,
    plotId: plot.id,
    kg,
    deliveredAt: timestamp,
    mock: true,
  };

  return {
    ok: true,
    delivery,
    remainingKg: nextRemaining,
  };
}
