import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const Module = require('node:module');

function loadTsModule(relPath) {
  const absTarget = path.resolve(ROOT, relPath);
  const origResolveFilename = Module._resolveFilename;
  const origTsHook = require.extensions['.ts'];

  Module._resolveFilename = function (request, parent, ...rest) {
    if (request.startsWith('@/')) {
      const candidate = path.resolve(ROOT, request.slice(2));
      if (existsSync(candidate + '.ts')) return candidate + '.ts';
      if (existsSync(candidate)) return candidate;
    }
    if (request.startsWith('.') && parent?.filename) {
      const candidate = path.resolve(path.dirname(parent.filename), request);
      if (existsSync(candidate + '.ts')) return candidate + '.ts';
    }
    return origResolveFilename.call(this, request, parent, ...rest);
  };

  require.extensions['.ts'] = function (mod, filename) {
    const source = readFileSync(filename, 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
      fileName: filename,
    });
    return mod._compile(outputText, filename);
  };

  try {
    return require(absTarget);
  } finally {
    Module._resolveFilename = origResolveFilename;
    if (origTsHook) {
      require.extensions['.ts'] = origTsHook;
    } else {
      delete require.extensions['.ts'];
    }
  }
}

const EXPECTED_MAPLIBRE_VERSION = '6.22.0';
const EXPECTED_ESRI_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const EXPECTED_ESRI_ATTRIBUTION =
  'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community';

const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
assert.equal(
  pkg.dependencies?.['maplibre-gl'],
  EXPECTED_MAPLIBRE_VERSION,
  `package.json must pin maplibre-gl to ${EXPECTED_MAPLIBRE_VERSION}`
);

const esriSource = readFileSync(path.join(ROOT, 'lib/sources/esri.ts'), 'utf8');
assert(esriSource.includes(EXPECTED_ESRI_TILE_URL), 'lib/sources/esri.ts missing exact ESRI_TILE_URL');
assert(
  esriSource.includes(EXPECTED_ESRI_ATTRIBUTION),
  'lib/sources/esri.ts missing exact ESRI_ATTRIBUTION'
);
assert(
  /DASHBOARD_ZOOM\s*=\s*\{[\s\S]*?min:\s*12[\s\S]*?max:\s*14/.test(esriSource),
  'lib/sources/esri.ts must define DASHBOARD_ZOOM with min: 12 and max: 14'
);
assert(
  /PLOT_ZOOM\s*=\s*\{[\s\S]*?min:\s*17[\s\S]*?max:\s*18/.test(esriSource),
  'lib/sources/esri.ts must define PLOT_ZOOM with min: 17 and max: 18'
);

const mapViewSource = readFileSync(path.join(ROOT, 'components/MapView.tsx'), 'utf8');
assert(mapViewSource.includes('ESRI_TILE_URL'), 'components/MapView.tsx must use ESRI_TILE_URL');
assert(mapViewSource.includes('ESRI_ATTRIBUTION'), 'components/MapView.tsx must render ESRI_ATTRIBUTION');
assert(
  mapViewSource.includes('DASHBOARD_ZOOM') && mapViewSource.includes('PLOT_ZOOM'),
  'components/MapView.tsx must use DASHBOARD_ZOOM and PLOT_ZOOM'
);
assert(
  mapViewSource.includes("import('maplibre-gl')"),
  'components/MapView.tsx must dynamically import maplibre-gl inside useEffect'
);
assert(
  mapViewSource.includes('computePlotsBounds') && mapViewSource.includes('fitBounds'),
  'components/MapView.tsx must fitBounds over all plot geometries'
);

const { boundsContainsPoint, computePlotsBounds, getGeometryCentroid } = loadTsModule('lib/geo/bounds.ts');
const fixtures = loadTsModule('lib/fixtures.ts');
const plots = fixtures.loadPlots();
assert.equal(plots.length, 8, `Expected 8 fixture plots, got ${plots.length}`);

const bounds = computePlotsBounds(plots);
assert(bounds !== null, 'Initial bounds across 8 plots must not be null');
const [[minLon, minLat], [maxLon, maxLat]] = bounds;
assert(minLon < maxLon && minLat < maxLat, 'Initial bounds must have non-zero span');

for (const plot of plots) {
  const centroid = getGeometryCentroid(plot.geometry);
  assert(
    boundsContainsPoint(bounds, centroid),
    `Initial bounds [${minLon}, ${minLat}]..[${maxLon}, ${maxLat}] must contain centroid of ${plot.id}`
  );
}

console.log(
  `map ok (maplibre-gl ${EXPECTED_MAPLIBRE_VERSION}, Esri World Imagery, attribution visible, zoom ${12}-${14} / ${17}-${18}, initial fitBounds [${minLon.toFixed(6)}, ${minLat.toFixed(6)}]..[${maxLon.toFixed(6)}, ${maxLat.toFixed(6)}] contains all ${plots.length} plot centroids)`
);
