import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET } from './route';

describe('GET /api/diag (T03)', () => {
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
    for (const key of keys) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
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
    const body = await res.json();

    expect(body.ok).toBe(false);
    expect(body.mode).toBe('cached');
    expect(body.missing).toContain('GFW_API_KEY');
    expect(body.missing).toContain('GEMINI_API_KEY');
    expect(body.missingSources).toContain('Global Nature Watch Data API');
    expect(body.missingSources).toContain('Gemini');
    expect(typeof body.checkedAt).toBe('string');
  });

  it('returns ok: true, mode: live, and missing: [] when fake keys are set', async () => {
    process.env.GFW_API_KEY = 'fake-gfw-key';
    process.env.GEMINI_API_KEY = 'fake-gemini-key';

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();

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
    const body = await res.json();

    expect(body.ok).toBe(true);
    expect(body.mode).toBe('cached');
    expect(body.missing).toEqual([]);
  });
});
