import { describe, expect, it } from 'vitest';
import { validateExportGeoJSON } from '@/lib/geo/export';
import { GET } from './route';

describe('GET /api/export (FIX-1)', () => {
  it('refuses blocked lot LOT-DEMO-B with 409 naming blocking plot P003', async () => {
    const res = await GET(new Request('http://localhost/api/export?lotId=LOT-DEMO-B'));
    expect(res.status).toBe(409);

    const body = (await res.json()) as {
      ok: boolean;
      lotId: string;
      status: string;
      blockingPlotIds: string[];
      error: string;
    };
    expect(body.ok).toBe(false);
    expect(body.lotId).toBe('LOT-DEMO-B');
    expect(body.status).toBe('BLOCKED');
    expect(body.blockingPlotIds).toContain('P003');
    expect(body.error).toContain('P003');
  });

  it('exports ready lot LOT-DEMO-A with 200 and 4 features carrying plotId and status green', async () => {
    const res = await GET(new Request('http://localhost/api/export?lotId=LOT-DEMO-A'));
    expect(res.status).toBe(200);

    const fc = (await res.json()) as {
      type: string;
      features: Array<{
        properties: { plotId: string; status: string; Area: number };
        geometry: { type: string };
      }>;
    };

    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(4);
    for (const feature of fc.features) {
      expect(typeof feature.properties.plotId).toBe('string');
      expect(feature.properties.plotId.length).toBeGreaterThan(0);
      expect(feature.properties.status).toBe('green');
    }

    const validation = validateExportGeoJSON(fc);
    expect(validation.valid).toBe(true);
  });
});
