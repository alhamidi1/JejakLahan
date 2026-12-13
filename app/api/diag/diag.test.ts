import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiagResponseSchema } from '@/lib/schemas';
import { clearMemoryCacheForTests } from '@/lib/sources/cache';
import { getDiagReport } from '@/lib/sources/diag';
import { GET } from './route';

describe('GET /api/diag (T03 + T12)', () => {
  const savedEnv: Record<string, string | undefined> = {};
  const keys = [
    'GFW_API_KEY',
    'GEMINI_API_KEY',
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
    'NEXT_PUBLIC_APP_URL',
    'DEMO_MODE',
  ];

  beforeEach(() => {
    clearMemoryCacheForTests();
    for (const key of keys) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const key of keys) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it('returns ok: false, mode: cached, and lists both missing keys when unset', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = DiagResponseSchema.parse(await res.json());

    expect(body.ok).toBe(false);
    expect(body.mode).toBe('cached');
    expect(body.missing).toContain('GFW_API_KEY');
    expect(body.missing).toContain('GEMINI_API_KEY');
    expect(body.missingSources).toContain('Global Nature Watch Data API');
    expect(body.missingSources).toContain('Gemini');
    expect(typeof body.checkedAt).toBe('string');
    expect(body.sources?.treeCoverLoss.ok).toBe(false);
    expect(body.sources?.integratedAlerts.ok).toBe(false);
    expect(body.sources?.baseline2020.ok).toBe(false);
    expect(body.sources?.geostore.ok).toBe(false);
  });

  it('returns ok: true, mode: live, and missing: [] when fake keys are set', async () => {
    process.env.GFW_API_KEY = 'fake-gfw-key';
    process.env.GEMINI_API_KEY = 'fake-gemini-key';

    const res = await GET();
    expect(res.status).toBe(200);
    const body = DiagResponseSchema.parse(await res.json());

    expect(body.ok).toBe(true);
    expect(body.mode).toBe('live');
    expect(body.missing).toEqual([]);
    expect(body.missingSources).toEqual([]);
  });

  it('respects DEMO_MODE=cached even when keys are set', async () => {
    process.env.GFW_API_KEY = 'fake-gfw-key';
    process.env.GEMINI_API_KEY = 'fake-gemini-key';
    process.env.DEMO_MODE = 'cached';

    const res = await GET();
    const body = DiagResponseSchema.parse(await res.json());

    expect(body.ok).toBe(true);
    expect(body.mode).toBe('cached');
    expect(body.missing).toEqual([]);
  });

  it('reports the 4 exact sources with dataset versions and caches within 24h (upstreamCalls === 1)', async () => {
    process.env.GFW_API_KEY = 'fake-gfw-key';
    process.env.GEMINI_API_KEY = 'fake-gemini-key';

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/geostore')) {
        return new Response('Method Not Allowed', { status: 405 });
      }
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    vi.stubGlobal('fetch', mockFetch);

    const res1 = await GET();
    expect(res1.status).toBe(200);
    const body1 = DiagResponseSchema.parse(await res1.json());

    expect(body1.ok).toBe(true);
    expect(body1.upstreamCalls).toBe(1);
    expect(body1.sources).toBeDefined();
    expect(Object.keys(body1.sources ?? {}).sort()).toEqual([
      'baseline2020',
      'geostore',
      'integratedAlerts',
      'treeCoverLoss',
    ]);
    expect(body1.sources?.treeCoverLoss).toMatchObject({
      ok: true,
      dataset: 'umd_tree_cover_loss',
      version: 'v1.13',
    });
    expect(body1.sources?.integratedAlerts).toMatchObject({
      ok: true,
      dataset: 'gfw_integrated_alerts',
      version: 'latest',
    });
    expect(body1.sources?.baseline2020).toMatchObject({
      ok: true,
      dataset: 'umd_tree_cover_density_2000',
      version: 'v1.6',
    });
    expect(body1.sources?.geostore).toMatchObject({
      ok: true,
      dataset: 'geostore',
      version: 'v1',
    });
    expect(mockFetch).toHaveBeenCalledTimes(4);

    // Second identical request within 24h returns cached diag without incrementing upstreamCalls
    const res2 = await GET();
    expect(res2.status).toBe(200);
    const body2 = DiagResponseSchema.parse(await res2.json());

    expect(body2.ok).toBe(true);
    expect(body2.upstreamCalls).toBe(1);
    expect(typeof body2.cacheAgeSeconds).toBe('number');
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it('marks ok: false when an upstream source probe fails', async () => {
    process.env.GFW_API_KEY = 'fake-gfw-key';
    process.env.GEMINI_API_KEY = 'fake-gemini-key';

    const failingFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('gfw_integrated_alerts')) {
        return new Response('Service Unavailable', { status: 503 });
      }
      if (url.endsWith('/geostore')) {
        return new Response('Method Not Allowed', { status: 405 });
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const report = await getDiagReport({
      fetchImpl: failingFetch,
      bypassCache: true,
    });
    expect(report.ok).toBe(false);
    expect(report.sources?.integratedAlerts.ok).toBe(false);
    expect(report.sources?.treeCoverLoss.ok).toBe(true);
  });
});
