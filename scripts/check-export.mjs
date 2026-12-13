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

const holeFixture = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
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

const exportedResults = [];
for (const lotId of ['LOT-DEMO-A', 'LOT-DEMO-B']) {
  const lot = lots.find((entry) => entry.id === lotId);
  assert(lot, `Missing fixture lot: ${lotId}`);

  const fc = buildLotExport(lot, plots, farms);
  const validation = validateExportGeoJSON(fc);
  assert.equal(
    validation.valid,
    true,
    `Export validation failed for ${lotId}: ${validation.checksFailed.join(', ')}`
  );

  const serialized = JSON.stringify(fc);
  assert(
    !/deforestation[\s-]free/i.test(serialized),
    `Forbidden phrase detected in ${lotId} export`
  );
  assert(
    !/"confidence"\s*:\s*-?\d/i.test(serialized),
    `Forbidden numeric confidence field detected in ${lotId} export`
  );

  if (lotId === 'LOT-DEMO-A') {
    const p004Feature = fc.features.find((f) =>
      f.properties.ProductionPlace.startsWith('P004')
    );
    assert(p004Feature, 'LOT-DEMO-A export missing P004');
    assert.equal(p004Feature.geometry.type, 'Point', 'P004 (< 4 ha) must export as Point');
    assert(p004Feature.properties.Area < 4, 'P004 Area must be < 4 ha');
  }

  exportedResults.push(`${lotId} (${fc.features.length} features ok)`);
}

// Verify negative direction: polygon with hole fails with NO_HOLES
const holeValidation = validateExportGeoJSON(holeFixture);
assert.equal(holeValidation.valid, false, 'Hole fixture must fail validation');
assert(
  holeValidation.checksFailed.includes('NO_HOLES'),
  `Expected NO_HOLES check failure, got: ${holeValidation.checksFailed.join(', ')}`
);

console.log(
  `export ok: ${exportedResults.join(', ')}; negative test rejected polygon with hole (NO_HOLES)`
);
