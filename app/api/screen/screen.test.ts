import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ScreenResponseSchema } from '@/lib/schemas';
import { clearMemoryCacheForTests } from '@/lib/sources/cache';
import { POST } from './route';

function makeRequest(body: unknown): Request {
  return new Request('http://localhost/api/screen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/screen (T11)', () => {
  const savedGfwKey = process.env.GFW_API_KEY;
  const savedGeminiKey = process.env.GEMINI_API_KEY;
  const savedDemoMode = process.env.DEMO_MODE;

  beforeEach(() => {
    clearMemoryCacheForTests();
    delete process.env.GFW_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.DEMO_MODE;
  });

  afterEach(() => {
    if (savedGfwKey === undefined) delete process.env.GFW_API_KEY;
    else process.env.GFW_API_KEY = savedGfwKey;

    if (savedGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedGeminiKey;

    if (savedDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = savedDemoMode;
  });

  it('returns red with an R1 hit for P003 in cached mode', async () => {
    const res = await POST(makeRequest({ plotId: 'P003', mode: 'cached' }));
    expect(res.status).toBe(200);

    const json = await res.json();
    const parsed = ScreenResponseSchema.parse(json);

    expect(parsed.plotId).toBe('P003');
    expect(parsed.status).toBe('red');
    expect(parsed.mode).toBe('cached');
    expect(parsed.mock).toBe(true);
    expect(parsed.hits.some((hit) => hit.rule === 'R1' && hit.status === 'red')).toBe(
      true
    );
  });

  it('returns yellow with an R3 hit for P002 in cached mode', async () => {
    const res = await POST(makeRequest({ plotId: 'P002', mode: 'cached' }));
    expect(res.status).toBe(200);

    const json = await res.json();
    const parsed = ScreenResponseSchema.parse(json);

    expect(parsed.plotId).toBe('P002');
    expect(parsed.status).toBe('yellow');
    expect(parsed.mode).toBe('cached');
    expect(parsed.hits.some((hit) => hit.rule === 'R3' && hit.status === 'yellow')).toBe(
      true
    );
  });

  it('returns yellow naming failing sources for every plot (including P001 & P003) in live mode when GFW_API_KEY is unset', async () => {
    for (const plotId of ['P001', 'P002', 'P003']) {
      const res = await POST(makeRequest({ plotId, mode: 'live' }));
      expect(res.status).toBe(200);

      const json = await res.json();
      const parsed = ScreenResponseSchema.parse(json);

      expect(parsed.plotId).toBe(plotId);
      expect(parsed.mode).toBe('live');
      expect(parsed.status).toBe('yellow');
      expect(parsed.hits.length).toBeGreaterThanOrEqual(4);
      expect(parsed.hits.every((hit) => hit.status === 'yellow')).toBe(true);
      expect(
        parsed.hits.some(
          (hit) =>
            hit.rule === 'R1' &&
            hit.source.includes('Global Nature Watch') &&
            hit.reason.includes('unavailable')
        )
      ).toBe(true);
    }
  });

  it('screens a drawn polygon in cached mode as yellow (never a false green)', async () => {
    const res = await POST(
      makeRequest({
        name: 'Drawn Test Plot',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [104.12, -5.05],
              [104.121, -5.05],
              [104.121, -5.049],
              [104.12, -5.049],
              [104.12, -5.05],
            ],
          ],
        },
      })
    );
    expect(res.status).toBe(200);

    const json = await res.json();
    const parsed = ScreenResponseSchema.parse(json);
    expect(parsed.status).toBe('yellow');
    expect(parsed.mode).toBe('cached');
  });

  it('returns 400 when neither plotId nor geometry is provided', async () => {
    const res = await POST(makeRequest({ mode: 'cached' }));
    expect(res.status).toBe(400);
  });
});
