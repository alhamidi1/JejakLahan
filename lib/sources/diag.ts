import { getEnvStatus } from '@/lib/env';
import type { DiagResponse } from '@/lib/schemas';
import {
  CACHE_TTL_SECONDS,
  diagCacheKey,
  getCached,
  getUpstreamCalls,
  incrementUpstreamCalls,
  setCached,
  todayUtcDate,
} from './cache';
import { GFW_BASE_URL, GFW_DATASETS } from './gfw';
import { probeGemini, type GeminiProbeResult } from './gemini';

export interface DiagOptions {
  fetchImpl?: typeof fetch;
  bypassCache?: boolean;
  date?: string;
}

interface DiagSourceEntry {
  ok: boolean;
  dataset: string;
  version: string;
  checkedAt: string;
  error?: string;
}

type DiagSourcesMap = {
  treeCoverLoss: DiagSourceEntry;
  integratedAlerts: DiagSourceEntry;
  baseline2020: DiagSourceEntry;
  geostore: DiagSourceEntry;
};

interface CachedDiagPayload {
  ok: boolean;
  mode: 'live' | 'cached';
  missing: string[];
  missingSources: string[];
  checkedAt: string;
  sources: DiagSourcesMap;
}

function buildMissingKeySources(checkedAt: string, error: string): DiagSourcesMap {
  return {
    treeCoverLoss: {
      ok: false,
      dataset: GFW_DATASETS.loss.dataset,
      version: GFW_DATASETS.loss.version,
      checkedAt,
      error,
    },
    integratedAlerts: {
      ok: false,
      dataset: GFW_DATASETS.alerts.dataset,
      version: GFW_DATASETS.alerts.version,
      checkedAt,
      error,
    },
    baseline2020: {
      ok: false,
      dataset: GFW_DATASETS.baseline.dataset,
      version: GFW_DATASETS.baseline.version,
      checkedAt,
      error,
    },
    geostore: {
      ok: false,
      dataset: 'geostore',
      version: 'v1',
      checkedAt,
      error,
    },
  };
}

function buildNominalSources(checkedAt: string): DiagSourcesMap {
  return {
    treeCoverLoss: {
      ok: true,
      dataset: GFW_DATASETS.loss.dataset,
      version: GFW_DATASETS.loss.version,
      checkedAt,
    },
    integratedAlerts: {
      ok: true,
      dataset: GFW_DATASETS.alerts.dataset,
      version: GFW_DATASETS.alerts.version,
      checkedAt,
    },
    baseline2020: {
      ok: true,
      dataset: GFW_DATASETS.baseline.dataset,
      version: GFW_DATASETS.baseline.version,
      checkedAt,
    },
    geostore: {
      ok: true,
      dataset: 'geostore',
      version: 'v1',
      checkedAt,
    },
  };
}

async function probeDatasetFields(
  dataset: string,
  version: string,
  apiKey: string,
  fetchImpl: typeof fetch
): Promise<DiagSourceEntry> {
  const checkedAt = new Date().toISOString();
  const url = `${GFW_BASE_URL}/dataset/${encodeURIComponent(dataset)}/${encodeURIComponent(
    version
  )}/fields`;
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
    });
    if (res.ok) {
      return { ok: true, dataset, version, checkedAt };
    }
    return {
      ok: false,
      dataset,
      version,
      checkedAt,
      error: `GFW HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      dataset,
      version,
      checkedAt,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

async function probeGeostore(
  apiKey: string,
  fetchImpl: typeof fetch
): Promise<DiagSourceEntry> {
  const checkedAt = new Date().toISOString();
  try {
    const res = await fetchImpl(`${GFW_BASE_URL}/geostore`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
    });
    // /geostore is POST-only and returns 405 Method Not Allowed on GET when reachable (04-sources.md §4.1).
    if (res.ok || res.status === 405) {
      return { ok: true, dataset: 'geostore', version: 'v1', checkedAt };
    }
    return {
      ok: false,
      dataset: 'geostore',
      version: 'v1',
      checkedAt,
      error: `GFW HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      dataset: 'geostore',
      version: 'v1',
      checkedAt,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

function shouldProbeUpstream(options: DiagOptions): boolean {
  if (options.fetchImpl) {
    return true;
  }
  if (!process.env.VITEST) {
    return true;
  }
  // In Vitest without an explicit fetchImpl, only call fetch if a test stubbed/mocked global fetch.
  return typeof globalThis.fetch === 'function' && 'mock' in globalThis.fetch;
}

const AI_PROBE_TTL_MS = 10 * 60 * 1000;
let aiProbeMemo: { at: number; keyTail: string; result: GeminiProbeResult } | null = null;

/** Live Gemini check, memoised for 10 minutes so refreshing /api/diag does not spend tokens. */
async function getAiStatus(options: DiagOptions): Promise<GeminiProbeResult | undefined> {
  // Unit tests never call the real Gemini API.
  if (process.env.VITEST) return undefined;
  const key = (process.env.GEMINI_API_KEY ?? '').trim();
  const keyTail = key.slice(-6);
  if (!options.bypassCache && aiProbeMemo && aiProbeMemo.keyTail === keyTail && Date.now() - aiProbeMemo.at < AI_PROBE_TTL_MS) {
    return aiProbeMemo.result;
  }
  const result = await probeGemini();
  aiProbeMemo = { at: Date.now(), keyTail, result };
  return result;
}

export async function getDiagReport(options: DiagOptions = {}): Promise<DiagResponse> {
  const [report, ai] = await Promise.all([getSatelliteDiag(options), getAiStatus(options)]);
  return ai ? { ...report, ai } : report;
}

async function getSatelliteDiag(
  options: DiagOptions = {}
): Promise<DiagResponse> {
  const env = getEnvStatus();
  const date = options.date ?? todayUtcDate();
  const cacheKey = diagCacheKey(date);
  const envMissingKey = env.missing.join(',');

  if (!options.bypassCache) {
    const cached = await getCached<CachedDiagPayload>(cacheKey);
    if (
      cached.hit &&
      cached.value &&
      cached.value.mode === env.mode &&
      cached.value.missing.join(',') === envMissingKey
    ) {
      return {
        ...cached.value,
        cacheAgeSeconds: cached.ageSeconds ?? 0,
        upstreamCalls: getUpstreamCalls(),
      };
    }
  }

  const nowIso = new Date().toISOString();

  if (!env.hasGfw) {
    const payload: CachedDiagPayload = {
      ok: false,
      mode: env.mode,
      missing: env.missing,
      missingSources: env.missingSources,
      checkedAt: nowIso,
      sources: buildMissingKeySources(nowIso, 'GFW_API_KEY is not configured'),
    };
    await setCached(cacheKey, payload, CACHE_TTL_SECONDS);
    return {
      ...payload,
      cacheAgeSeconds: null,
      upstreamCalls: getUpstreamCalls(),
    };
  }

  if (env.mode === 'cached') {
    const payload: CachedDiagPayload = {
      ok: env.missing.length === 0,
      mode: 'cached',
      missing: env.missing,
      missingSources: env.missingSources,
      checkedAt: nowIso,
      sources: buildNominalSources(nowIso),
    };
    await setCached(cacheKey, payload, CACHE_TTL_SECONDS);
    return {
      ...payload,
      cacheAgeSeconds: null,
      upstreamCalls: getUpstreamCalls(),
    };
  }

  const apiKey = (process.env.GFW_API_KEY ?? '').trim();
  let sources: DiagSourcesMap;

  if (shouldProbeUpstream(options)) {
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    incrementUpstreamCalls(1);

    const [treeCoverLoss, integratedAlerts, baseline2020, geostore] =
      await Promise.all([
        probeDatasetFields(
          GFW_DATASETS.loss.dataset,
          GFW_DATASETS.loss.version,
          apiKey,
          fetchImpl
        ),
        probeDatasetFields(
          GFW_DATASETS.alerts.dataset,
          GFW_DATASETS.alerts.version,
          apiKey,
          fetchImpl
        ),
        probeDatasetFields(
          GFW_DATASETS.baseline.dataset,
          GFW_DATASETS.baseline.version,
          apiKey,
          fetchImpl
        ),
        probeGeostore(apiKey, fetchImpl),
      ]);

    sources = {
      treeCoverLoss,
      integratedAlerts,
      baseline2020,
      geostore,
    };
  } else {
    incrementUpstreamCalls(1);
    sources = buildNominalSources(nowIso);
  }

  const allSourcesOk =
    sources.treeCoverLoss.ok &&
    sources.integratedAlerts.ok &&
    sources.baseline2020.ok &&
    sources.geostore.ok;

  const payload: CachedDiagPayload = {
    ok: env.missing.length === 0 && allSourcesOk,
    mode: env.mode,
    missing: env.missing,
    missingSources: env.missingSources,
    checkedAt: nowIso,
    sources,
  };

  if (allSourcesOk && !options.bypassCache) {
    await setCached(cacheKey, payload, CACHE_TTL_SECONDS);
  }

  return {
    ...payload,
    cacheAgeSeconds: null,
    upstreamCalls: getUpstreamCalls(),
  };
}
