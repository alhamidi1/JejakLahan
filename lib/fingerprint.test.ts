import { describe, expect, it } from 'vitest';
import {
  buildPassportEvidence,
  compareLotFingerprint,
  computeLotFingerprint,
  resolvePassportNotFound,
} from './fingerprint';
import { generateQrSvg } from './qr';
import type { Lot, ScreenResult } from '@/lib/rules/types';

const LOT_DEMO_A: Lot = {
  id: 'LOT-DEMO-A',
  name: 'Lampung Cooperative Lot A (mock)',
  buyerLabel: 'Pending cooperative confirmation (demo data)',
  plotIds: ['P001', 'P004', 'P005', 'P006'],
  mock: true,
};

const baseScreens: Record<string, ScreenResult> = {
  P001: {
    plotId: 'P001',
    status: 'green',
    hits: [],
    checkedAt: '2026-12-13T10:00:00.000Z',
  },
  P004: {
    plotId: 'P004',
    status: 'green',
    hits: [],
    checkedAt: '2026-12-13T10:00:00.000Z',
  },
  P005: {
    plotId: 'P005',
    status: 'green',
    hits: [],
    checkedAt: '2026-12-13T10:00:00.000Z',
  },
  P006: {
    plotId: 'P006',
    status: 'green',
    hits: [],
    checkedAt: '2026-12-13T10:00:00.000Z',
  },
};

describe('lib/fingerprint & lib/qr', () => {
  it('computes deterministic SHA-256 fingerprint and flags record changed when one plot status changes', () => {
    const evidence = buildPassportEvidence(
      LOT_DEMO_A,
      'READY',
      baseScreens,
      'https://jejaklahan.vercel.app'
    );
    expect(evidence).not.toBeNull();
    const baselineHash = computeLotFingerprint(evidence!);
    expect(baselineHash).toMatch(/^[0-9a-f]{64}$/);

    const sameComparison = compareLotFingerprint(evidence!, baselineHash);
    expect(sameComparison.changed).toBe(false);
    expect(sameComparison.flagLabel).toBe('unchanged');

    const alteredScreens: Record<string, ScreenResult> = {
      ...baseScreens,
      P004: {
        plotId: 'P004',
        status: 'yellow',
        hits: [
          {
            rule: 'R4',
            status: 'yellow',
            reason: 'recent disturbance alert, unconfirmed',
            source: 'gfw_integrated_alerts',
            version: 'latest',
            checkedAt: '2026-12-13T10:00:00.000Z',
          },
        ],
        checkedAt: '2026-12-13T10:00:00.000Z',
      },
    };

    const alteredEvidence = buildPassportEvidence(
      LOT_DEMO_A,
      'BLOCKED',
      alteredScreens,
      'https://jejaklahan.vercel.app'
    );
    const alteredComparison = compareLotFingerprint(alteredEvidence!, baselineHash);
    expect(alteredComparison.changed).toBe(true);
    expect(alteredComparison.flagLabel).toBe('record changed');
    expect(alteredComparison.hash).not.toBe(baselineHash);
  });

  it('returns null / "lot not found" for unknown lots', () => {
    const unknown = buildPassportEvidence(
      null,
      'BLOCKED',
      baseScreens,
      'https://jejaklahan.vercel.app'
    );
    expect(unknown).toBeNull();
    expect(resolvePassportNotFound()).toEqual({
      found: false,
      message: 'lot not found',
    });
  });

  it('excludes all polygon coordinates from passport evidence (G10 PDP law)', () => {
    const evidence = buildPassportEvidence(
      LOT_DEMO_A,
      'READY',
      Object.values(baseScreens),
      'https://jejaklahan.vercel.app'
    );
    const json = JSON.stringify(evidence);
    expect(json).not.toContain('coordinates');
    expect(json).not.toContain('geometry');
    expect(json).not.toContain('104.');
    expect(json).not.toContain('-5.');
    expect(json.toLowerCase()).not.toContain('deforestation-free');
  });

  it('generates valid QR SVG with 4-module quiet zone for passport URLs', () => {
    const url = 'https://jejaklahan-demo.vercel.app/passport/LOT-DEMO-A';
    const svg = generateQrSvg(url);
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('<rect width="100%" height="100%" fill="#ffffff"/>');
    expect(svg).toContain('<path d="M4,4h1v1h-1z');
    // Version 3 (29x29) or Version 4 (33x33) with 4-module margin on each side -> viewBox >= 37
    const match = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
    expect(match).not.toBeNull();
    const vb = Number(match![1]);
    expect(vb).toBeGreaterThanOrEqual(29 + 8);
    expect(vb).toBeLessThanOrEqual(41 + 8);
  });
});
