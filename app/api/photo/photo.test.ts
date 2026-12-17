import { describe, expect, it } from 'vitest';
import { PhotoResponseSchema } from '@/lib/schemas';
import { evaluateR4 } from '@/lib/rules/r4';
import { evaluateR5 } from '@/lib/rules/r5';
import type { Plot, SourceBundle } from '@/lib/rules/types';
import { handlePhotoCheck, POST } from './route';

const samplePlot: Plot = {
  id: 'P_DRAWN',
  name: 'Drawn Farm Plot',
  farmId: 'F001',
  farmName: 'Sumber Jaya (mock)',
  areaHa: 1.5,
  hasFarmRecord: false,
  mock: true,
  geometry: {
    type: 'Point',
    coordinates: [104.112, -5.025],
  },
};

function makeCleanBundle(): SourceBundle {
  return {
    loss: {
      ok: true,
      data: { rows: [] },
      source: 'umd_tree_cover_loss',
      version: 'v1.13',
      checkedAt: '2026-12-13',
    },
    baseline: {
      ok: true,
      data: { treeCover2000Ha: 1.0, loss2001To2020Ha: 0 },
      source: 'umd_tree_cover_density_2000',
      version: 'v1.6',
      checkedAt: '2026-12-13',
    },
    legal: {
      ok: true,
      data: { rows: [{ state_forest: null, iucn_cat: null, ha: 1.5 }] },
      source: 'wdpa_protected_areas / idn_forest_area',
      version: 'v1.13',
      checkedAt: '2026-12-13',
    },
    alerts: {
      ok: true,
      data: { rows: [] },
      source: 'gfw_integrated_alerts',
      version: 'latest',
      checkedAt: '2026-12-13',
    },
  };
}

describe('POST /api/photo & handlePhotoCheck (T19)', () => {
  it('attaches a valid farm class to R4, includes baseline disclaimer, and strips numeric confidence', async () => {
    const { status, body } = await handlePhotoCheck(
      {
        plotId: 'P_DRAWN',
        imageBase64: 'ZmFrZS1pbWFnZS1ieXRlcw==',
        mimeType: 'image/jpeg',
        capturedAt: '2026-12-10T09:00:00.000Z',
        uploadedAt: '2026-12-13T09:00:00.000Z',
      },
      {
        recordedModelOutput: {
          class: 'coffee under shade',
          reason: 'Mature coffee shrubs growing beneath shade canopy trees.',
          visible_evidence: 'Rows of coffee bushes with dark green shade canopy.',
          confidence: 0.92,
        },
        checkedAt: '2026-12-13T09:00:00.000Z',
      }
    );

    expect(status).toBe(200);
    const parsed = PhotoResponseSchema.parse(body);
    expect(parsed.ok).toBe(true);
    expect(parsed.attached).toBe(true);
    expect(parsed.data?.class).toBe('coffee under shade');
    expect(body.ruleTarget).toBe('R4');
    expect(body.baselineDisclaimer).toContain('2020 forest baseline');

    // Serialized JSON must contain zero numeric confidence fields
    const serialized = JSON.stringify(body);
    expect(serialized).not.toMatch(/"confidence"\s*:\s*-?\d/i);
    expect('confidence' in (body.data ?? {})).toBe(false);

    // Confirm attachment clears R4 when R1 & R2 are clean
    const r5 = evaluateR5({
      ok: true,
      data: parsed.data,
      source: 'gemini-4-hydrogen',
      checkedAt: parsed.checkedAt,
    });
    const r4 = evaluateR4(samplePlot, makeCleanBundle(), r5, true, parsed.checkedAt);
    expect(r4?.cleared).toBe(true);
    expect(r4?.status).toBe('green');
  });

  it('rejects out-of-list class and returns photo check unavailable with nothing attached', async () => {
    const { status, body } = await handlePhotoCheck(
      {
        plotId: 'P002',
        imageBase64: 'ZmFrZS1pbWFnZS1ieXRlcw==',
        mimeType: 'image/jpeg',
        capturedAt: '2026-12-10T09:00:00.000Z',
        uploadedAt: '2026-12-13T09:00:00.000Z',
      },
      {
        recordedModelOutput: {
          class: 'urban highway',
          reason: 'Roadway visible',
          visible_evidence: 'Asphalt road',
          confidence: 0.88,
        },
      }
    );

    expect(status).toBe(200);
    const parsed = PhotoResponseSchema.parse(body);
    expect(parsed.ok).toBe(false);
    expect(parsed.attached).toBe(false);
    expect(parsed.unavailable).toBe(true);
    expect(parsed.message).toBe('photo check unavailable');
    expect(parsed.data).toBeNull();
    expect(JSON.stringify(body)).not.toMatch(/"confidence"\s*:\s*-?\d/i);
  });

  it('rejects stale capture date (>30 days) as photo check unavailable', async () => {
    const { status, body } = await handlePhotoCheck(
      {
        plotId: 'P002',
        imageBase64: 'ZmFrZS1pbWFnZS1ieXRlcw==',
        capturedAt: '2026-10-01T09:00:00.000Z',
        uploadedAt: '2026-12-13T09:00:00.000Z',
      },
      {
        recordedModelOutput: {
          class: 'coffee under shade',
          reason: 'Coffee under canopy.',
          visible_evidence: 'Coffee trees.',
        },
      }
    );

    expect(status).toBe(200);
    const parsed = PhotoResponseSchema.parse(body);
    expect(parsed.ok).toBe(false);
    expect(parsed.attached).toBe(false);
    expect(parsed.message).toBe('photo check unavailable');
  });

  it('accepts local YYYY-MM-DD dates up to 24h ahead of UTC (e.g. UTC+7 Indonesia) and rejects dates >1 day in the future', async () => {
    const nextDayRes = await handlePhotoCheck(
      {
        plotId: 'P_DRAWN',
        imageBase64: 'ZmFrZS1pbWFnZS1ieXRlcw==',
        mimeType: 'image/jpeg',
        capturedAt: '2026-12-18',
        uploadedAt: '2026-12-17T20:40:00.000Z',
      },
      {
        recordedModelOutput: {
          class: 'cocoa under shade',
          reason: 'Mature cocoa trees beneath shade canopy.',
          visible_evidence: 'Cocoa pods and canopy.',
        },
      }
    );
    expect(nextDayRes.status).toBe(200);
    expect(nextDayRes.body.ok).toBe(true);
    expect(nextDayRes.body.attached).toBe(true);

    const farFutureRes = await handlePhotoCheck(
      {
        plotId: 'P_DRAWN',
        imageBase64: 'ZmFrZS1pbWFnZS1ieXRlcw==',
        mimeType: 'image/jpeg',
        capturedAt: '2026-12-25',
        uploadedAt: '2026-12-17T20:40:00.000Z',
      },
      {
        recordedModelOutput: {
          class: 'cocoa under shade',
          reason: 'Mature cocoa trees beneath shade canopy.',
          visible_evidence: 'Cocoa pods and canopy.',
        },
      }
    );
    expect(farFutureRes.status).toBe(200);
    expect(farFutureRes.body.ok).toBe(false);
    expect(farFutureRes.body.message).toBe('photo check unavailable');
  });

  it('returns photo check unavailable cleanly via POST when GEMINI_API_KEY is unset', async () => {
    const savedKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const res = await POST(
        new Request('http://localhost/api/photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plotId: 'P002',
            imageBase64: 'ZmFrZS1pbWFnZS1ieXRlcw==',
            capturedAt: new Date().toISOString(),
          }),
        })
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      const parsed = PhotoResponseSchema.parse(body);
      expect(parsed.ok).toBe(false);
      expect(parsed.attached).toBe(false);
      expect(parsed.message).toBe('photo check unavailable');
    } finally {
      if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = savedKey;
    }
  });
});
