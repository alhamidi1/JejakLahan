import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const EXPECTED_MAPLIBRE_VERSION = '6.22.0';
const EXPECTED_ESRI_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const EXPECTED_ESRI_ATTRIBUTION =
  'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community';

function assert(condition, message) {
  if (!condition) {
    console.error(`check-map failed: ${message}`);
    process.exit(1);
  }
}

const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
assert(
  pkg.dependencies?.['maplibre-gl'] === EXPECTED_MAPLIBRE_VERSION,
  `package.json must pin maplibre-gl to ${EXPECTED_MAPLIBRE_VERSION}, got ${pkg.dependencies?.['maplibre-gl']}`
);

const esriSource = readFileSync(path.join(ROOT, 'lib/sources/esri.ts'), 'utf8');
assert(
  esriSource.includes(EXPECTED_ESRI_TILE_URL),
  'lib/sources/esri.ts missing exact ESRI_TILE_URL'
);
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
assert(
  mapViewSource.includes('ESRI_TILE_URL'),
  'components/MapView.tsx must use ESRI_TILE_URL'
);
assert(
  mapViewSource.includes('ESRI_ATTRIBUTION'),
  'components/MapView.tsx must render ESRI_ATTRIBUTION'
);
assert(
  mapViewSource.includes('DASHBOARD_ZOOM') && mapViewSource.includes('PLOT_ZOOM'),
  'components/MapView.tsx must use DASHBOARD_ZOOM and PLOT_ZOOM'
);
assert(
  mapViewSource.includes("import('maplibre-gl')"),
  'components/MapView.tsx must dynamically import maplibre-gl inside useEffect'
);

console.log(
  `map ok (maplibre-gl ${EXPECTED_MAPLIBRE_VERSION}, Esri World Imagery, attribution visible, zoom ${12}-${14} / ${17}-${18})`
);
