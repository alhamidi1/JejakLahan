import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Plot } from '@/lib/rules/types';
import {
  clearMemoryCacheForTests,
  getUpstreamCalls,
  screenCacheKey,
} from './cache';
import { GFW_BASE_URL, GFW_QUERIES, fetchGfwSourceBundle } from './gfw';

const samplePlot: Plot = {
  id: 'P003',
  name: 'Plot Tiga',
  farmId: 'F1',
  farmName: 'Sumber Jaya (mock)',
  areaHa: 6.1,
  mock: true,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [104.12, -5.05],
        [104.1225, -5.05],
        [104.1225, -5.048],
        [104.12, -5.048],
        [104.12, -5.05],
      ],
    ],
  },
};

function makeSuccessFetch(
  capturedHeaders: Array<HeadersInit | undefined>,
  capturedUrls: string[],
  capturedBodies: Array<Record<string, unknown>>
) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    capturedUrls.push(url);
    capturedHeaders.push(init?.headers);
    const body =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : {};
    capturedBodies.push(body);
    const sql = String(body.sql ?? '');

    if (url.includes('/umd_tree_cover_loss/') && sql.includes('GROUP BY umd_tree_cover_loss__year')) {
      return new Response(
        JSON.stringify({
          data: [
            { yr: 2019, ha: 0 },
            { yr: 2022, ha: 0.34 },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('/umd_tree_cover_density_2000/')) {
      return new Response(JSON.stringify({ data: [{ ha: 5.8 }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/idn_forest_area/')) {
      return new Response(
        JSON.stringify({ data: [{ state_forest: 'Other Utilization Area', ha: 6.1 }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('/wdpa_protected_areas/')) {
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/gfw_integrated_alerts/latest/query/json')) {
      return new Response(null, {
        status: 307,
        headers: { Location: 'http://gfw-data-api-elb-123.us-east-1.elb.amazonaws.com/dataset/gfw_integrated_alerts/v20261213/query/json' },
      });
    }
    if (url.includes('/gfw_integrated_alerts/v20261213/query/json')) {
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('Not found', { status: 404 });
  }) as unknown as typeof fetch;
}

describe('lib/sources/gfw', () => {
  const originalKey = process.env.GFW_API_KEY;
  const originalRedisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalRedisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    clearMemoryCacheForTests();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GFW_API_KEY;
    else process.env.GFW_API_KEY = originalKey;
    if (originalRedisUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = originalRedisUrl;
    if (originalRedisToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = originalRedisToken;
    vi.restoreAllMocks();
  });

  it('returns ok: false with missing_key for all 4 sources when GFW_API_KEY is unset', async () => {
    delete process.env.GFW_API_KEY;
    const res = await fetchGfwSourceBundle(samplePlot, {
      minSpacingMs: 0,
      date: '2026-12-13',
    });

    expect(res.cached).toBe(false);
    expect(res.bundle.loss.ok).toBe(false);
    expect(res.bundle.loss.errorKind).toBe('missing_key');
    expect(res.bundle.baseline.ok).toBe(false);
    expect(res.bundle.baseline.errorKind).toBe('missing_key');
    expect(res.bundle.legal.ok).toBe(false);
    expect(res.bundle.legal.errorKind).toBe('missing_key');
    expect(res.bundle.alerts.ok).toBe(false);
    expect(res.bundle.alerts.errorKind).toBe('missing_key');
  });

  it('runs 5 POST geometry SQL queries with x-api-key, rewrites 307 redirects onto GFW_BASE_URL, and caches 24h under jl:screen:<plotId>:<date>', async () => {
    process.env.GFW_API_KEY = 'test-gfw-key';
    const capturedHeaders: Array<HeadersInit | undefined> = [];
    const capturedUrls: string[] = [];
    const capturedBodies: Array<Record<string, unknown>> = [];
    const mockFetch = makeSuccessFetch(capturedHeaders, capturedUrls, capturedBodies);

    const first = await fetchGfwSourceBundle(samplePlot, {
      fetchImpl: mockFetch,
      minSpacingMs: 0,
      retryBaseMs: 1,
      date: '2026-12-13',
    });

    expect(first.cached).toBe(false);
    expect(first.cacheKey).toBe(screenCacheKey('P003', '2026-12-13'));
    expect(first.cacheKey).toBe('jl:screen:P003:2026-12-13');
    expect(first.geostoreId).toBeNull();
    expect(first.bundle.loss.ok).toBe(true);
    expect(first.bundle.loss.data?.rows).toContainEqual({ yr: 2022, ha: 0.34 });
    expect(first.bundle.baseline.ok).toBe(true);
    expect(first.bundle.baseline.data?.treeCover2000Ha).toBe(5.8);
    expect(first.bundle.legal.ok).toBe(true);
    expect(first.bundle.legal.data?.rows).toEqual([{ state_forest: null, iucn_cat: null, ha: 1 }]);
    expect(first.bundle.alerts.ok).toBe(true);

    // 5 SQL queries + 1 rewritten 307 redirect hop = 6 fetch calls
    expect(capturedUrls).toHaveLength(6);
    expect(capturedUrls[0]).toBe(`${GFW_BASE_URL}/dataset/umd_tree_cover_loss/v1.13/query/json`);
    expect(capturedUrls[1]).toBe(`${GFW_BASE_URL}/dataset/umd_tree_cover_density_2000/v1.6/query/json`);
    expect(capturedUrls[2]).toBe(`${GFW_BASE_URL}/dataset/idn_forest_area/latest/query/json`);
    expect(capturedUrls[3]).toBe(`${GFW_BASE_URL}/dataset/wdpa_protected_areas/latest/query/json`);
    expect(capturedUrls[4]).toBe(`${GFW_BASE_URL}/dataset/gfw_integrated_alerts/latest/query/json`);
    expect(capturedUrls[5]).toBe(`${GFW_BASE_URL}/dataset/gfw_integrated_alerts/v20261213/query/json`);

    expect(capturedBodies[0]?.sql).toBe(GFW_QUERIES.q1LossByYear);
    expect(capturedBodies[1]?.sql).toBe(GFW_QUERIES.q2Baseline2000);
    expect(capturedBodies[2]?.sql).toBe(GFW_QUERIES.q3IdnForestOverlap);
    expect(capturedBodies[3]?.sql).toBe(GFW_QUERIES.q3WdpaOverlap);
    expect(capturedBodies[4]?.sql).toBe(GFW_QUERIES.q4AlertsAfterCutoff);
    expect(capturedBodies[5]?.sql).toBe(GFW_QUERIES.q4AlertsAfterCutoff);
    expect(capturedBodies[5]?.geometry).toEqual(samplePlot.geometry);

    for (const h of capturedHeaders) {
      const record = h as Record<string, string>;
      expect(record['x-api-key']).toBe('test-gfw-key');
    }

    expect(getUpstreamCalls()).toBe(1);

    // Second call within 24h hits cache without calling fetch or incrementing upstreamCalls
    const second = await fetchGfwSourceBundle(samplePlot, {
      fetchImpl: mockFetch,
      minSpacingMs: 0,
      retryBaseMs: 1,
      date: '2026-12-13',
    });

    expect(second.cached).toBe(true);
    expect(second.cacheKey).toBe('jl:screen:P003:2026-12-13');
    expect(capturedUrls).toHaveLength(6);
    expect(getUpstreamCalls()).toBe(1);
  });

  it('retries at most twice on 429 and 403 and marks failed sources ok: false when exhausted', async () => {
    process.env.GFW_API_KEY = 'test-gfw-key';

    let calls429 = 0;
    const fetch429 = vi.fn(async () => {
      calls429 += 1;
      return new Response('rate limited', { status: 429 });
    }) as unknown as typeof fetch;

    const res429 = await fetchGfwSourceBundle(samplePlot, {
      fetchImpl: fetch429,
      minSpacingMs: 0,
      retryBaseMs: 1,
      maxRetries: 2,
      date: '2026-12-13',
    });

    // 4 executed query blocks * (1 initial attempt + 2 retries) = 12 calls (Q3 short-circuits on IDN failure)
    expect(calls429).toBe(12);
    expect(res429.bundle.loss.ok).toBe(false);
    expect(res429.bundle.loss.errorKind).toBe('rate_limit');

    let calls403 = 0;
    const fetch403 = vi.fn(async () => {
      calls403 += 1;
      return new Response('forbidden', { status: 403 });
    }) as unknown as typeof fetch;

    const res403 = await fetchGfwSourceBundle(samplePlot, {
      fetchImpl: fetch403,
      minSpacingMs: 0,
      retryBaseMs: 1,
      maxRetries: 2,
      date: '2026-12-13',
    });

    expect(calls403).toBe(12);
    expect(res403.bundle.loss.ok).toBe(false);
    expect(res403.bundle.loss.errorKind).toBe('error');
  });
});
