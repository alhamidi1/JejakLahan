import { describe, expect, it } from 'vitest';
import {
  evaluateLot,
  getPlotDeliverySummary,
  removePlotFromLot,
  tryAddDelivery,
} from './lots';
import type { Delivery, Lot, Plot, ScreenResult } from '@/lib/rules/types';

const makeScreen = (
  plotId: string,
  status: 'green' | 'yellow' | 'red',
  reason = 'tree cover loss after cutoff'
): ScreenResult => ({
  plotId,
  status,
  checkedAt: '2026-12-13T10:00:00.000Z',
  hits:
    status === 'green'
      ? []
      : [
          {
            rule: status === 'red' ? 'R1' : 'R3',
            status,
            reason,
            source: 'umd_tree_cover_loss',
            version: 'v1.13',
            checkedAt: '2026-12-13T10:00:00.000Z',
            hectares: status === 'red' ? 0.34 : undefined,
            years: status === 'red' ? [2022] : undefined,
          },
        ],
});

const screensByPlotId: Record<string, ScreenResult> = {
  P001: makeScreen('P001', 'green'),
  P003: makeScreen('P003', 'red', 'tree cover loss in 2022 (0.34 ha)'),
  P004: makeScreen('P004', 'green'),
  P005: makeScreen('P005', 'green'),
  P006: makeScreen('P006', 'green'),
  P007: makeScreen('P007', 'green'),
};

const LOT_DEMO_A: Lot = {
  id: 'LOT-DEMO-A',
  name: 'Lampung Cooperative Lot A (mock)',
  buyerLabel: 'Pending cooperative confirmation (demo data)',
  plotIds: ['P001', 'P004', 'P005', 'P006'],
  mock: true,
};

const LOT_DEMO_B: Lot = {
  id: 'LOT-DEMO-B',
  name: 'Lampung Cooperative Lot B (mock)',
  buyerLabel: 'Pending cooperative confirmation (demo data)',
  plotIds: ['P003', 'P007'],
  mock: true,
};

const P005: Plot = {
  id: 'P005',
  name: 'Kebun Lima (mock)',
  farmId: 'F002',
  farmName: 'Way Tenong (mock)',
  areaHa: 4.5,
  yieldCapKg: 4050,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [104.2, -5.05],
        [104.202, -5.05],
        [104.202, -5.052],
        [104.2, -5.052],
        [104.2, -5.05],
      ],
    ],
  },
  mock: true,
};

const existingDeliveries: Delivery[] = [
  {
    id: 'DEL-1',
    plotId: 'P005',
    lotId: 'LOT-DEMO-A',
    kg: 2100,
    deliveredAt: '2026-12-01T08:00:00.000Z',
    mock: true,
  },
  {
    id: 'DEL-2',
    plotId: 'P005',
    lotId: 'LOT-DEMO-A',
    kg: 1500,
    deliveredAt: '2026-12-08T08:00:00.000Z',
    mock: true,
  },
];

describe('lib/lots', () => {
  it('evaluates LOT-DEMO-A as READY when all 4 plots are green', () => {
    const evalA = evaluateLot(LOT_DEMO_A, screensByPlotId);
    expect(evalA.status).toBe('READY');
    expect(evalA.plotCount).toBe(4);
    expect(evalA.greenCount).toBe(4);
    expect(evalA.yellowCount).toBe(0);
    expect(evalA.redCount).toBe(0);
    expect(evalA.blockingPlots).toHaveLength(0);
  });

  it('evaluates LOT-DEMO-B as BLOCKED naming P003, and removing P003 makes it READY', () => {
    const evalB = evaluateLot(LOT_DEMO_B, screensByPlotId);
    expect(evalB.status).toBe('BLOCKED');
    expect(evalB.redCount).toBe(1);
    expect(evalB.greenCount).toBe(1);
    expect(evalB.blockingPlots).toHaveLength(1);
    expect(evalB.blockingPlots[0].plotId).toBe('P003');
    expect(evalB.blockingPlots[0].status).toBe('red');
    expect(evalB.blockingPlots[0].reason).toContain('0.34 ha');

    const updatedLotB = removePlotFromLot(LOT_DEMO_B, 'P003');
    expect(updatedLotB.plotIds).toEqual(['P007']);
    const evalBAfter = evaluateLot(updatedLotB, screensByPlotId);
    expect(evalBAfter.status).toBe('READY');
    expect(evalBAfter.plotCount).toBe(1);
    expect(evalBAfter.greenCount).toBe(1);
    expect(evalBAfter.blockingPlots).toHaveLength(0);
  });

  it('treats empty lot as BLOCKED', () => {
    const emptyLot: Lot = { ...LOT_DEMO_B, plotIds: [] };
    const result = evaluateLot(emptyLot, screensByPlotId);
    expect(result.status).toBe('BLOCKED');
  });

  it('refuses an over-cap delivery on P005 with exact remaining kg and accepts within-cap delivery', () => {
    const summary = getPlotDeliverySummary(P005, existingDeliveries);
    expect(summary.capKg).toBe(4050);
    expect(summary.deliveredKg).toBe(3600);
    expect(summary.remainingKg).toBe(450);

    const refused = tryAddDelivery(P005, existingDeliveries, 700, '2026-12-13T10:00:00.000Z');
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.remainingKg).toBe(450);
      expect(refused.error).toBe(
        'Delivery of 700 kg refused: exceeds yield cap; 450 kg remaining.'
      );
    }

    const accepted = tryAddDelivery(P005, existingDeliveries, 300, '2026-12-13T10:00:00.000Z');
    expect(accepted.ok).toBe(true);
    if (accepted.ok) {
      expect(accepted.delivery.kg).toBe(300);
      expect(accepted.delivery.mock).toBe(true);
      expect(accepted.remainingKg).toBe(150);
    }

    const nonPositive = tryAddDelivery(P005, existingDeliveries, 0);
    expect(nonPositive.ok).toBe(false);
  });
});
