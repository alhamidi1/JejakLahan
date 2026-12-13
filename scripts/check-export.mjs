import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const Module = require('node:module');

function loadTsModule(relPath) {
  const absTarget = path.resolve(rootDir, relPath);
  const origResolveFilename = Module._resolveFilename;
  const origTsHook = require.extensions['.ts'];

  Module._resolveFilename = function (request, parent, ...rest) {
    if (request.startsWith('@/')) {
      const candidate = path.resolve(rootDir, request.slice(2));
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

const { buildLotExport, validateExportGeoJSON } = loadTsModule('lib/geo/export.ts');
const fixtures = loadTsModule('lib/fixtures.ts');
const exportRoute = loadTsModule('app/api/export/route.ts');

const holeFixture = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        plotId: 'P001',
        status: 'green',
        ProducerName: 'Sumber Jaya (mock)',
        ProducerCountry: 'ID',
        ProductionPlace: 'P001 - Hole Fixture',
        Area: 5.0,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [104.112, -5.025],
            [104.1142, -5.025],
            [104.1142, -5.02323],
            [104.112, -5.02323],
            [104.112, -5.025],
          ],
          [
            [104.1125, -5.0245],
            [104.1135, -5.0245],
            [104.1135, -5.0237],
            [104.1125, -5.0237],
            [104.1125, -5.0245],
          ],
        ],
      },
    },
  ],
};

const args = process.argv.slice(2);
if (args.includes('--test-hole')) {
  const holeResult = validateExportGeoJSON(holeFixture);
  if (!holeResult.valid) {
    const checks = holeResult.checksFailed.join(', ');
    console.error(`FAIL (${checks}): ${holeResult.errors.map((e) => e.message).join('; ')}`);
    process.exit(1);
  }
  console.error('Expected hole fixture to fail NO_HOLES, but validation passed');
  process.exit(1);
}

const lots = fixtures.loadLots();
const plots = fixtures.loadPlots();
const farms = fixtures.loadFarms();
const expectedScreens = fixtures.loadExpectedScreens();

// 1) Verify /api/export route enforces green-only export:
//    LOT-DEMO-B must return 409 naming P003; LOT-DEMO-A must return 200 with 4 features.
const blockedRes = await exportRoute.GET(
  new Request('http://localhost/api/export?lotId=LOT-DEMO-B')
);
assert.equal(
  blockedRes.status,
  409,
  `Expected /api/export?lotId=LOT-DEMO-B to return 409, got ${blockedRes.status}`
);
const blockedBody = await blockedRes.json();
assert(
  Array.isArray(blockedBody.blockingPlotIds) && blockedBody.blockingPlotIds.includes('P003'),
  `Expected 409 JSON body to name P003 in blockingPlotIds, got: ${JSON.stringify(blockedBody)}`
);
assert(
  typeof blockedBody.error === 'string' && blockedBody.error.includes('P003'),
  `Expected 409 error message to name P003, got: ${blockedBody.error}`
);

const readyRes = await exportRoute.GET(
  new Request('http://localhost/api/export?lotId=LOT-DEMO-A')
);
assert.equal(
  readyRes.status,
  200,
  `Expected /api/export?lotId=LOT-DEMO-A to return 200, got ${readyRes.status}`
);
const readyFc = await readyRes.json();
assert.equal(readyFc.features.length, 4, 'LOT-DEMO-A export must contain 4 features');
for (const feature of readyFc.features) {
  assert(
    typeof feature.properties?.plotId === 'string' && feature.properties.plotId.length > 0,
    'Every exported feature must carry properties.plotId'
  );
  assert.equal(
    feature.properties?.status,
    'green',
    `LOT-DEMO-A feature ${feature.properties?.plotId} must have status green`
  );
}
const routeValidation = validateExportGeoJSON(readyFc);
assert.equal(
  routeValidation.valid,
  true,
  `Route export validation failed for LOT-DEMO-A: ${routeValidation.checksFailed.join(', ')}`
);

const p004Feature = readyFc.features.find((f) =>
  f.properties.ProductionPlace.startsWith('P004')
);
assert(p004Feature, 'LOT-DEMO-A export missing P004');
assert.equal(p004Feature.geometry.type, 'Point', 'P004 (< 4 ha) must export as Point');
assert(p004Feature.properties.Area < 4, 'P004 Area must be < 4 ha');

const readySerialized = JSON.stringify(readyFc);
assert(
  !/deforestation[\s-]free/i.test(readySerialized),
  'Forbidden phrase detected in LOT-DEMO-A export'
);
assert(
  !/"confidence"\s*:\s*-?\d/i.test(readySerialized),
  'Forbidden numeric confidence field detected in LOT-DEMO-A export'
);

// 2) Verify buildLotExport includes plotId & non-clean status if invoked directly on LOT-DEMO-B
const lotB = lots.find((entry) => entry.id === 'LOT-DEMO-B');
assert(lotB, 'Missing fixture lot: LOT-DEMO-B');
const lotBFc = buildLotExport(lotB, plots, farms, expectedScreens);
const p003Feature = lotBFc.features.find((f) => f.properties.plotId === 'P003');
assert(p003Feature, 'LOT-DEMO-B buildLotExport missing P003');
assert.equal(p003Feature.properties.status, 'red', 'P003 export feature must retain red status');

// 3) Verify negative direction: polygon with hole fails with NO_HOLES
const holeValidation = validateExportGeoJSON(holeFixture);
assert.equal(holeValidation.valid, false, 'Hole fixture must fail validation');
assert(
  holeValidation.checksFailed.includes('NO_HOLES'),
  `Expected NO_HOLES check failure, got: ${holeValidation.checksFailed.join(', ')}`
);

console.log(
  'export ok: LOT-DEMO-A (200, 4 features ok with plotId+status), LOT-DEMO-B (409 refused naming P003); negative test rejected polygon with hole (NO_HOLES)'
);
