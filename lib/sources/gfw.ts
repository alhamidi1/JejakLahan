// Global Nature Watch (GFW) Data API adapter (docs/build/04-sources.md §4.1).
// Server-only: never import or call from client components.

import type {
  AlertRow,
  AlertsData,
  BaselineData,
  ErrorKind,
  GeoJsonGeometry,
  LegalData,
  LegalRow,
  LossData,
  LossRow,
  Plot,
  SourceBundle,
  SourceResult,
} from '@/lib/rules/types';
import {
  CACHE_TTL_SECONDS,
  getCached,
  incrementUpstreamCalls,
  screenCacheKey,
  setCached,
  todayUtcDate,
} from './cache';

export const GFW_BASE_URL = 'https://data-api.globalforestwatch.org';
export const MAX_QUERIES_PER_SCREENING = 5;
export const DEFAULT_TOTAL_TIMEOUT_MS = 25000;
export const DEFAULT_MIN_SPACING_MS = 200;
export const DEFAULT_MAX_RETRIES = 2;
export const DEFAULT_RETRY_BASE_MS = 300;
const MAX_REDIRECT_HOPS = 3;

export const GFW_DATASETS = {
  loss: {
    dataset: 'umd_tree_cover_loss',
    version: 'v1.13',
    label: 'Global Nature Watch, tree cover loss (Hansen/UMD GLAD)',
  },
  baseline: {
    dataset: 'umd_tree_cover_density_2000',
    version: 'v1.6',
    label: 'Global Nature Watch, tree cover density 2000 (Hansen/UMD GLAD)',
  },
  legal: {
    dataset: 'idn_forest_area',
    version: 'latest',
    label: 'Global Nature Watch, protected areas & state forest (WDPA / IDN)',
  },
  idnForest: {
    dataset: 'idn_forest_area',
    version: 'latest',
    label: 'Global Nature Watch, Indonesia forest area (KLHK / IDN)',
  },
  wdpa: {
    dataset: 'wdpa_protected_areas',
    version: 'latest',
    label: 'Global Nature Watch, protected areas (WDPA)',
  },
  alerts: {
    dataset: 'gfw_integrated_alerts',
    version: 'latest',
    label: 'Global Nature Watch, integrated deforestation alerts (GLAD-L, GLAD-S2, RADD)',
  },
} as const;

export const GFW_QUERIES = {
  q1LossByYear:
    'SELECT umd_tree_cover_loss__year AS yr, SUM(area__ha) AS ha FROM data WHERE umd_tree_cover_loss__year >= 2001 GROUP BY umd_tree_cover_loss__year',
  q2Baseline2000:
    'SELECT SUM(area__ha) AS ha FROM data WHERE umd_tree_cover_density_2000__threshold >= 10',
  q3LegalOverlap:
    'SELECT class AS state_forest, SUM(gfw_area__ha) AS ha FROM data GROUP BY class',
  q3IdnForestOverlap:
    'SELECT class AS state_forest, SUM(gfw_area__ha) AS ha FROM data GROUP BY class',
  q3WdpaOverlap:
    'SELECT iucn_cat, SUM(gfw_area__ha) AS ha FROM data GROUP BY iucn_cat',
  q4AlertsAfterCutoff:
    "SELECT gfw_integrated_alerts__date AS d, gfw_integrated_alerts__confidence AS c, SUM(area__ha) AS ha FROM data WHERE gfw_integrated_alerts__date >= '2021-01-01' GROUP BY gfw_integrated_alerts__date, gfw_integrated_alerts__confidence",
} as const;

const NON_FOREST_IDN_CLASSES = new Set([
  'other utilization area',
  'apl',
  'water body',
  'non forest',
  'other land',
]);

export interface GfwQueryOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  totalTimeoutMs?: number;
  minSpacingMs?: number;
  maxRetries?: number;
  retryBaseMs?: number;
  date?: string;
  bypassCache?: boolean;
}

export interface GfwScreeningOutput {
  bundle: SourceBundle;
  cached: boolean;
  cacheKey: string;
  cachedAt: string;
  ageSeconds: number;
  geostoreId: string | null;
  geometrySignature?: string;
}

function assertServerOnly(): void {
  if (typeof window !== 'undefined') {
    throw new Error('Global Nature Watch client is server-only');
  }
}

class GfwHttpError extends Error {
  status: number;
  errorKind: ErrorKind;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.errorKind = status === 429 ? 'rate_limit' : 'error';
  }
}

function classifyError(err: unknown): { errorKind: ErrorKind; message: string } {
  if (err instanceof GfwHttpError) {
    return { errorKind: err.errorKind, message: err.message };
  }
  if (err instanceof Error) {
    if (
      err.name === 'AbortError' ||
      err.message.toLowerCase().includes('timeout') ||
      err.message.toLowerCase().includes('timed out')
    ) {
      return { errorKind: 'timeout', message: err.message };
    }
    return { errorKind: 'error', message: err.message };
  }
  return { errorKind: 'error', message: 'Unknown GFW error' };
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 403 || status >= 500;
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

interface RequestScheduler {
  waitTurn: (signal?: AbortSignal) => Promise<void>;
}

function createRequestScheduler(minSpacingMs: number): RequestScheduler {
  let lastRequestAt = 0;
  return {
    async waitTurn(signal?: AbortSignal): Promise<void> {
      if (minSpacingMs <= 0) return;
      const now = Date.now();
      const elapsed = now - lastRequestAt;
      if (lastRequestAt > 0 && elapsed < minSpacingMs) {
        await sleepWithSignal(minSpacingMs - elapsed, signal);
      }
      lastRequestAt = Date.now();
    },
  };
}

function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

function resolveGfwRedirectUrl(currentUrl: string, locationHeader: string): string {
  const resolved = new URL(locationHeader, currentUrl);
  return new URL(`${resolved.pathname}${resolved.search}`, GFW_BASE_URL).toString();
}

async function fetchJsonWithRetry(
  url: string,
  init: RequestInit,
  opts: {
    fetchImpl: typeof fetch;
    scheduler: RequestScheduler;
    maxRetries: number;
    retryBaseMs: number;
    signal?: AbortSignal;
  }
): Promise<unknown> {
  let attempt = 0;
  while (true) {
    if (opts.signal?.aborted) {
      throw opts.signal.reason ?? new DOMException('Aborted', 'AbortError');
    }

    await opts.scheduler.waitTurn(opts.signal);

    let res: Response;
    try {
      let currentUrl = url;
      let hop = 0;
      while (true) {
        res = await opts.fetchImpl(currentUrl, {
          ...init,
          redirect: 'manual',
          signal: opts.signal,
        });
        if (!isRedirectStatus(res.status)) {
          break;
        }
        const location = res.headers.get('location');
        if (!location || hop >= MAX_REDIRECT_HOPS) {
          break;
        }
        currentUrl = resolveGfwRedirectUrl(currentUrl, location);
        hop += 1;
      }
    } catch (err) {
      const { errorKind } = classifyError(err);
      if (errorKind === 'timeout' || opts.signal?.aborted || attempt >= opts.maxRetries) {
        throw err;
      }
      const delayMs = opts.retryBaseMs * 2 ** attempt;
      attempt += 1;
      await sleepWithSignal(delayMs, opts.signal);
      continue;
    }

    if (res.ok) {
      return await res.json();
    }

    const bodyText = await res.text().catch(() => '');
    const httpErr = new GfwHttpError(
      res.status,
      `GFW HTTP ${res.status}${bodyText ? `: ${bodyText.slice(0, 200)}` : ''}`
    );

    if (!isRetryableStatus(res.status) || attempt >= opts.maxRetries) {
      throw httpErr;
    }

    const delayMs = opts.retryBaseMs * 2 ** attempt;
    attempt += 1;
    await sleepWithSignal(delayMs, opts.signal);
  }
}

export async function createGeostore(
  geometry: GeoJsonGeometry,
  apiKey: string,
  opts: {
    fetchImpl?: typeof fetch;
    scheduler?: RequestScheduler;
    maxRetries?: number;
    retryBaseMs?: number;
    signal?: AbortSignal;
  } = {}
): Promise<string> {
  assertServerOnly();
  const fetchImpl = opts.fetchImpl ?? fetch;
  const scheduler = opts.scheduler ?? createRequestScheduler(0);
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryBaseMs = opts.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;

  const json = (await fetchJsonWithRetry(
    `${GFW_BASE_URL}/geostore`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({ geometry }),
    },
    { fetchImpl, scheduler, maxRetries, retryBaseMs, signal: opts.signal }
  )) as Record<string, unknown>;

  const dataObj =
    json?.data && typeof json.data === 'object'
      ? (json.data as Record<string, unknown>)
      : null;

  const geostoreId =
    (typeof dataObj?.id === 'string' && dataObj.id) ||
    (typeof dataObj?.geostore_id === 'string' && dataObj.geostore_id) ||
    (typeof json?.geostore_id === 'string' && json.geostore_id) ||
    (typeof json?.id === 'string' && json.id) ||
    '';

  if (!geostoreId) {
    throw new Error('GFW geostore response missing geostore_id');
  }
  return geostoreId;
}

export async function runGfwQuery<TRow = Record<string, unknown>>(
  dataset: string,
  version: string,
  sql: string,
  geostoreId: string,
  apiKey: string,
  opts: {
    fetchImpl?: typeof fetch;
    scheduler?: RequestScheduler;
    maxRetries?: number;
    retryBaseMs?: number;
    signal?: AbortSignal;
  } = {}
): Promise<TRow[]> {
  assertServerOnly();
  const fetchImpl = opts.fetchImpl ?? fetch;
  const scheduler = opts.scheduler ?? createRequestScheduler(0);
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryBaseMs = opts.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;

  const url = `${GFW_BASE_URL}/dataset/${encodeURIComponent(dataset)}/${encodeURIComponent(
    version
  )}/query/json?sql=${encodeURIComponent(sql)}&geostore_id=${encodeURIComponent(geostoreId)}`;

  const json = await fetchJsonWithRetry(
    url,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
    },
    { fetchImpl, scheduler, maxRetries, retryBaseMs, signal: opts.signal }
  );

  if (Array.isArray(json)) {
    return json as TRow[];
  }
  if (json && typeof json === 'object' && Array.isArray((json as { data?: unknown }).data)) {
    return (json as { data: TRow[] }).data;
  }
  throw new Error(`GFW query ${dataset}/${version} returned unexpected payload shape`);
}

export async function runGfwGeometryQuery<TRow = Record<string, unknown>>(
  dataset: string,
  version: string,
  sql: string,
  geometry: GeoJsonGeometry,
  apiKey: string,
  opts: {
    fetchImpl?: typeof fetch;
    scheduler?: RequestScheduler;
    maxRetries?: number;
    retryBaseMs?: number;
    signal?: AbortSignal;
  } = {}
): Promise<TRow[]> {
  assertServerOnly();
  const fetchImpl = opts.fetchImpl ?? fetch;
  const scheduler = opts.scheduler ?? createRequestScheduler(0);
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryBaseMs = opts.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;

  const url = `${GFW_BASE_URL}/dataset/${encodeURIComponent(dataset)}/${encodeURIComponent(
    version
  )}/query/json`;

  const json = await fetchJsonWithRetry(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({ sql, geometry }),
    },
    { fetchImpl, scheduler, maxRetries, retryBaseMs, signal: opts.signal }
  );

  if (Array.isArray(json)) {
    return json as TRow[];
  }
  if (json && typeof json === 'object' && Array.isArray((json as { data?: unknown }).data)) {
    return (json as { data: TRow[] }).data;
  }
  throw new Error(`GFW geometry query ${dataset}/${version} returned unexpected payload shape`);
}

function makeFailureResult<T>(
  source: string,
  version: string,
  checkedAt: string,
  errorKind: ErrorKind,
  error: string
): SourceResult<T> {
  return {
    ok: false,
    data: null,
    source,
    version,
    checkedAt,
    error,
    errorKind,
  };
}

function buildMissingKeyBundle(checkedAt: string): SourceBundle {
  const err = 'Missing GFW_API_KEY';
  return {
    loss: makeFailureResult(
      GFW_DATASETS.loss.label,
      GFW_DATASETS.loss.version,
      checkedAt,
      'missing_key',
      err
    ),
    baseline: makeFailureResult(
      GFW_DATASETS.baseline.label,
      GFW_DATASETS.baseline.version,
      checkedAt,
      'missing_key',
      err
    ),
    legal: makeFailureResult(
      GFW_DATASETS.legal.label,
      GFW_DATASETS.legal.version,
      checkedAt,
      'missing_key',
      err
    ),
    alerts: makeFailureResult(
      GFW_DATASETS.alerts.label,
      GFW_DATASETS.alerts.version,
      checkedAt,
      'missing_key',
      err
    ),
  };
}

export async function fetchGfwSourceBundle(
  plot: Pick<Plot, 'id' | 'geometry'>,
  options: GfwQueryOptions = {}
): Promise<GfwScreeningOutput> {
  assertServerOnly();

  const date = options.date ?? todayUtcDate();
  const cacheKey = screenCacheKey(plot.id, date);
  const nowIso = new Date().toISOString();
  const geometrySignature = JSON.stringify(plot.geometry);

  if (!options.bypassCache) {
    const cached = await getCached<GfwScreeningOutput>(cacheKey);
    if (cached.hit && cached.value && cached.value.geometrySignature === geometrySignature) {
      return {
        ...cached.value,
        cached: true,
        cacheKey,
        cachedAt: cached.cachedAt ?? cached.value.cachedAt,
        ageSeconds: cached.ageSeconds ?? 0,
      };
    }
  }

  const apiKey = (options.apiKey ?? process.env.GFW_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      bundle: buildMissingKeyBundle(nowIso),
      cached: false,
      cacheKey,
      cachedAt: nowIso,
      ageSeconds: 0,
      geostoreId: null,
    };
  }

  const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
  const minSpacingMs = options.minSpacingMs ?? DEFAULT_MIN_SPACING_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryBaseMs = options.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;
  const fetchImpl = options.fetchImpl ?? fetch;

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => {
    controller.abort(new Error(`GFW screening timed out after ${totalTimeoutMs}ms`));
  }, totalTimeoutMs);

  const scheduler = createRequestScheduler(minSpacingMs);
  let queryCount = 0;

  try {
    incrementUpstreamCalls(1);

    const executeBoundedQuery = async <TRow>(
      dataset: string,
      version: string,
      sql: string
    ): Promise<TRow[]> => {
      if (queryCount >= MAX_QUERIES_PER_SCREENING) {
        throw new Error(`Exceeded max ${MAX_QUERIES_PER_SCREENING} queries per screening`);
      }
      queryCount += 1;
      return runGfwGeometryQuery<TRow>(dataset, version, sql, plot.geometry, apiKey, {
        fetchImpl,
        scheduler,
        maxRetries,
        retryBaseMs,
        signal: controller.signal,
      });
    };

    // Q1: loss by year (>= 2001)
    let lossResult: SourceResult<LossData>;
    let q1Rows: LossRow[] | null = null;
    try {
      const rows = await executeBoundedQuery<Record<string, unknown>>(
        GFW_DATASETS.loss.dataset,
        GFW_DATASETS.loss.version,
        GFW_QUERIES.q1LossByYear
      );
      const lossRows: LossRow[] = rows.map((r) => ({
        yr: Number(r.yr ?? r.umd_tree_cover_loss__year ?? 0),
        ha: Number(r.ha ?? r.area__ha ?? 0),
      }));
      q1Rows = lossRows;
      lossResult = {
        ok: true,
        data: { rows: lossRows },
        source: GFW_DATASETS.loss.label,
        version: GFW_DATASETS.loss.version,
        checkedAt: new Date().toISOString(),
      };
    } catch (err) {
      const { errorKind, message } = classifyError(err);
      console.error('[GFW]', plot.id, 'q1-loss', errorKind, message);
      lossResult = makeFailureResult(
        GFW_DATASETS.loss.label,
        GFW_DATASETS.loss.version,
        new Date().toISOString(),
        errorKind,
        message
      );
    }

    // Q2: 2020 baseline (tree cover density 2000 >= 10% + loss 2001..2020 from Q1)
    let baselineResult: SourceResult<BaselineData>;
    try {
      const q2Rows = await executeBoundedQuery<Record<string, unknown>>(
        GFW_DATASETS.baseline.dataset,
        GFW_DATASETS.baseline.version,
        GFW_QUERIES.q2Baseline2000
      );
      if (!q1Rows) {
        baselineResult = makeFailureResult(
          GFW_DATASETS.baseline.label,
          GFW_DATASETS.baseline.version,
          new Date().toISOString(),
          lossResult.errorKind ?? 'error',
          lossResult.error ?? 'Missing 2001-2020 loss data for baseline'
        );
      } else {
        const treeCover2000Ha = q2Rows.reduce(
          (acc, r) => acc + Number(r.ha ?? r.area__ha ?? 0),
          0
        );
        const loss2001To2020Ha = q1Rows
          .filter((r) => r.yr >= 2001 && r.yr <= 2020)
          .reduce((acc, r) => acc + r.ha, 0);

        baselineResult = {
          ok: true,
          data: { treeCover2000Ha, loss2001To2020Ha },
          source: GFW_DATASETS.baseline.label,
          version: GFW_DATASETS.baseline.version,
          checkedAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      const { errorKind, message } = classifyError(err);
      console.error('[GFW]', plot.id, 'q2-baseline', errorKind, message);
      baselineResult = makeFailureResult(
        GFW_DATASETS.baseline.label,
        GFW_DATASETS.baseline.version,
        new Date().toISOString(),
        errorKind,
        message
      );
    }

    // Q3: legal status overlap (IDN KLHK forest estate + WDPA protected areas)
    let legalResult: SourceResult<LegalData>;
    try {
      const q3IdnRows = await executeBoundedQuery<Record<string, unknown>>(
        GFW_DATASETS.idnForest.dataset,
        GFW_DATASETS.idnForest.version,
        GFW_QUERIES.q3IdnForestOverlap
      );
      const q3WdpaRows = await executeBoundedQuery<Record<string, unknown>>(
        GFW_DATASETS.wdpa.dataset,
        GFW_DATASETS.wdpa.version,
        GFW_QUERIES.q3WdpaOverlap
      );

      const legalRows: LegalRow[] = [];

      for (const r of q3IdnRows) {
        const sfRaw = r.state_forest ?? r.class;
        const sfText = typeof sfRaw === 'string' ? sfRaw.trim() : '';
        if (!sfText || NON_FOREST_IDN_CLASSES.has(sfText.toLowerCase())) {
          continue;
        }
        legalRows.push({
          state_forest: sfText,
          iucn_cat: null,
          ha: Number(r.ha ?? r.area__ha ?? r.gfw_area__ha ?? 0),
        });
      }

      for (const r of q3WdpaRows) {
        const iucnRaw = r.iucn_cat ?? r.wdpa_protected_areas__iucn_cat;
        const iucnText = typeof iucnRaw === 'string' ? iucnRaw.trim() : '';
        if (!iucnText) {
          continue;
        }
        legalRows.push({
          state_forest: null,
          iucn_cat: iucnText,
          ha: Number(r.ha ?? r.area__ha ?? r.gfw_area__ha ?? 0),
        });
      }

      // Both upstream queries succeeded with zero overlapping state-forest or protected-area polygons
      if (legalRows.length === 0) {
        legalRows.push({ state_forest: null, iucn_cat: null, ha: 1 });
      }

      legalResult = {
        ok: true,
        data: { rows: legalRows },
        source: GFW_DATASETS.legal.label,
        version: GFW_DATASETS.legal.version,
        checkedAt: new Date().toISOString(),
      };
    } catch (err) {
      const { errorKind, message } = classifyError(err);
      console.error('[GFW]', plot.id, 'q3-legal', errorKind, message);
      legalResult = makeFailureResult(
        GFW_DATASETS.legal.label,
        GFW_DATASETS.legal.version,
        new Date().toISOString(),
        errorKind,
        message
      );
    }

    // Q4: integrated alerts after cutoff (>= 2021-01-01)
    let alertsResult: SourceResult<AlertsData>;
    try {
      const q4Rows = await executeBoundedQuery<Record<string, unknown>>(
        GFW_DATASETS.alerts.dataset,
        GFW_DATASETS.alerts.version,
        GFW_QUERIES.q4AlertsAfterCutoff
      );
      const alertRows: AlertRow[] = q4Rows.map((r) => ({
        d: String(r.d ?? r.gfw_integrated_alerts__date ?? ''),
        c: String(r.c ?? r.gfw_integrated_alerts__confidence ?? ''),
        ha: Number(r.ha ?? r.area__ha ?? 0),
      }));
      alertsResult = {
        ok: true,
        data: { rows: alertRows },
        source: GFW_DATASETS.alerts.label,
        version: GFW_DATASETS.alerts.version,
        checkedAt: new Date().toISOString(),
      };
    } catch (err) {
      const { errorKind, message } = classifyError(err);
      console.error('[GFW]', plot.id, 'q4-alerts', errorKind, message);
      alertsResult = makeFailureResult(
        GFW_DATASETS.alerts.label,
        GFW_DATASETS.alerts.version,
        new Date().toISOString(),
        errorKind,
        message
      );
    }

    const bundle: SourceBundle = {
      loss: lossResult,
      baseline: baselineResult,
      legal: legalResult,
      alerts: alertsResult,
    };

    const output: GfwScreeningOutput = {
      bundle,
      cached: false,
      cacheKey,
      cachedAt: new Date().toISOString(),
      ageSeconds: 0,
      geostoreId: null,
      geometrySignature,
    };

    const allSucceeded =
      bundle.loss.ok && bundle.baseline.ok && bundle.legal.ok && bundle.alerts.ok;

    if (allSucceeded && !options.bypassCache) {
      const saved = await setCached(cacheKey, output, CACHE_TTL_SECONDS);
      output.cachedAt = saved.cachedAt;
    }

    return output;
  } finally {
    clearTimeout(timeoutHandle);
  }
}
