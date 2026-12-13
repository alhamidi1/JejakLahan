import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GFW_BASE_URL = 'https://data-api.globalforestwatch.org';

const QUERIES = [
  {
    key: 'q1-loss',
    dataset: 'umd_tree_cover_loss',
    version: 'v1.13',
    sql: 'SELECT umd_tree_cover_loss__year AS yr, SUM(area__ha) AS ha FROM data WHERE umd_tree_cover_loss__year >= 2001 GROUP BY 1 ORDER BY 1',
  },
  {
    key: 'q2-baseline',
    dataset: 'umd_tree_cover_density_2000',
    version: 'v1.6',
    sql: 'SELECT SUM(area__ha) AS ha FROM data WHERE umd_tree_cover_density_2000__threshold >= 10',
  },
  {
    key: 'q3-legal',
    dataset: 'umd_tree_cover_loss',
    version: 'v1.13',
    sql: 'SELECT idn_forest_area__class AS state_forest, wdpa_protected_areas__iucn_cat AS iucn_cat, SUM(area__ha) AS ha FROM data GROUP BY 1, 2',
  },
  {
    key: 'q4-alerts',
    dataset: 'gfw_integrated_alerts',
    version: 'latest',
    sql: "SELECT gfw_integrated_alerts__date AS d, gfw_integrated_alerts__confidence AS c, SUM(area__ha) AS ha FROM data WHERE gfw_integrated_alerts__date >= '2021-01-01' GROUP BY 1, 2 ORDER BY 1",
  },
];

function parsePlotArg(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--plot' && argv[i + 1]) {
      return argv[i + 1];
    }
    if (argv[i].startsWith('--plot=')) {
      return argv[i].slice('--plot='.length);
    }
  }
  return 'P003';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const apiKey = (process.env.GFW_API_KEY ?? '').trim();
  if (!apiKey) {
    console.error('Missing required environment variable: GFW_API_KEY');
    process.exit(3);
  }

  const plotId = parsePlotArg(process.argv.slice(2));
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const plotsPath = path.join(rootDir, 'fixtures', 'plots.geojson');

  if (!existsSync(plotsPath)) {
    console.error(`Fixture file not found: ${plotsPath}`);
    process.exit(1);
  }

  const fc = JSON.parse(readFileSync(plotsPath, 'utf8'));
  const feature = (fc.features ?? []).find(
    (f) => f?.properties?.id === plotId || f?.id === plotId
  );

  if (!feature?.geometry) {
    console.error(`Plot "${plotId}" not found in fixtures/plots.geojson`);
    process.exit(1);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('GFW probe timed out after 15s')), 15000);

  try {
    const geoRes = await fetch(`${GFW_BASE_URL}/geostore`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({ geometry: feature.geometry }),
      signal: controller.signal,
    });

    if (!geoRes.ok) {
      const text = await geoRes.text().catch(() => '');
      console.error(`POST /geostore failed: HTTP ${geoRes.status} ${text}`);
      process.exit(1);
    }

    const geoJson = await geoRes.json();
    const geostoreId =
      geoJson?.data?.id ?? geoJson?.data?.geostore_id ?? geoJson?.geostore_id ?? geoJson?.id;

    if (!geostoreId) {
      console.error('POST /geostore returned no geostore_id');
      process.exit(1);
    }

    const outDir = path.join(rootDir, 'fixtures', 'source-cache');
    mkdirSync(outDir, { recursive: true });
    const checkedAt = new Date().toISOString();

    for (const q of QUERIES) {
      await sleep(1000);
      const url = `${GFW_BASE_URL}/dataset/${encodeURIComponent(q.dataset)}/${encodeURIComponent(
        q.version
      )}/query/json?sql=${encodeURIComponent(q.sql)}&geostore_id=${encodeURIComponent(
        geostoreId
      )}`;

      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-api-key': apiKey,
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.error(`Query ${q.key} (${q.dataset}/${q.version}) failed: HTTP ${res.status} ${text}`);
        process.exit(1);
      }

      const payload = await res.json();
      const outPath = path.join(outDir, `probe-${plotId}-${q.key}.json`);
      writeFileSync(
        outPath,
        JSON.stringify(
          {
            plotId,
            geostoreId,
            dataset: q.dataset,
            version: q.version,
            checkedAt,
            sql: q.sql,
            response: payload,
          },
          null,
          2
        ) + '\n',
        'utf8'
      );
      console.log(`Wrote ${path.relative(rootDir, outPath)}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
