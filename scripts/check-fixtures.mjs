import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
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

function sphericalAreaHa(ring) {
  const R = 6371007.181;
  const toRad = (deg) => (deg * Math.PI) / 180;
  let sum = 0;
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    const p1 = ring[i === 0 ? n - 1 : i - 1];
    const p2 = ring[i];
    const p3 = ring[(i + 1) % n];
    sum += (toRad(p3[0]) - toRad(p1[0])) * Math.sin(toRad(p2[1]));
  }
  return Math.abs((sum * R * R) / 2) / 10000;
}

function countDecimals(val) {
  const str = String(val);
  const idx = str.indexOf('.');
  return idx === -1 ? 0 : str.length - idx - 1;
}

function assertNoForbiddenFieldsOrPhrases(value, contextPath) {
  if (typeof value === 'string') {
    assert(
      !value.toLowerCase().includes('deforestation-free'),
      `Forbidden phrase "deforestation-free" in ${contextPath}`
    );
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) =>
      assertNoForbiddenFieldsOrPhrases(item, `${contextPath}[${idx}]`)
    );
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      if (key === 'confidence' && typeof val === 'number') {
        throw new Error(`Forbidden numeric confidence field at ${contextPath}.${key}`);
      }
      assertNoForbiddenFieldsOrPhrases(val, `${contextPath}.${key}`);
    }
  }
}

const { screen } = loadTsModule('lib/rules/engine.ts');
const fixtures = loadTsModule('lib/fixtures.ts');

const farms = fixtures.loadFarms();
const plots = fixtures.loadPlots();
const plotsFc = fixtures.loadPlotsFeatureCollection();
const lots = fixtures.loadLots();
const deliveries = fixtures.loadDeliveries();
const expectedScreens = fixtures.loadExpectedScreens();

// Check no forbidden phrases or numeric confidence fields across all fixture objects
assertNoForbiddenFieldsOrPhrases(farms, 'farms');
assertNoForbiddenFieldsOrPhrases(plotsFc, 'plots');
assertNoForbiddenFieldsOrPhrases(lots, 'lots');
assertNoForbiddenFieldsOrPhrases(deliveries, 'deliveries');
assertNoForbiddenFieldsOrPhrases(expectedScreens, 'expected-screens');

// Farms checks
assert.equal(farms.length, 3, 'Expected 3 farms');
for (const farm of farms) {
  assert.equal(farm.mock, true, `Farm ${farm.id} must have mock: true`);
}
assert.deepEqual(
  farms.map((f) => f.name),
  ['Sumber Jaya (mock)', 'Way Tenong (mock)', 'Sukau (mock)']
);

// Plots checks
assert.equal(plots.length, 8, 'Expected 8 plots');
assert.equal(plotsFc.mock, true, 'plots.geojson FeatureCollection must have mock: true');

const counts = { green: 0, yellow: 0, red: 0 };
const screenLines = [];

for (const plot of plots) {
  assert.equal(plot.mock, true, `Plot ${plot.id} must have mock: true`);
  assert.equal(plot.geometry.type, 'Polygon', `Plot ${plot.id} must be Polygon`);
  const ring = plot.geometry.coordinates[0];
  assert.equal(ring.length, 5, `Plot ${plot.id} must be closed 4-corner polygon`);
  assert.deepEqual(ring[0], ring[ring.length - 1], `Plot ${plot.id} ring must close`);
  for (const [lon, lat] of ring) {
    assert(countDecimals(lon) <= 6, `Plot ${plot.id} lon ${lon} exceeds 6 decimals`);
    assert(countDecimals(lat) <= 6, `Plot ${plot.id} lat ${lat} exceeds 6 decimals`);
  }

  const computedHa = Number(sphericalAreaHa(ring).toFixed(4));
  assert(
    Math.abs(plot.areaHa - computedHa) <= 0.0005,
    `Plot ${plot.id} areaHa (${plot.areaHa}) disagrees with equal-area (${computedHa})`
  );
  assert.equal(
    plot.yieldCapKg,
    Math.round(plot.areaHa * 900),
    `Plot ${plot.id} yieldCapKg mismatch`
  );
  assert(plot.sbtnCited, `Plot ${plot.id} must carry sbtnCited metadata`);

  const cacheRecord = fixtures.loadSourceCacheRecord(plot.id);
  assert(cacheRecord, `Missing source cache for ${plot.id}`);
  assert.equal(cacheRecord.mock, true, `Source cache ${plot.id} must have mock: true`);
  assert.equal(cacheRecord.recordedAt, '2026-12-13');
  assertNoForbiddenFieldsOrPhrases(cacheRecord, `source-cache/${plot.id}`);

  const result = screen(plot, cacheRecord.bundle, cacheRecord.recordedAt);
  const expected = expectedScreens[plot.id];
  assert(expected, `Missing expected screen for ${plot.id}`);
  assert.equal(expected.mock, true, `Expected screen ${plot.id} must have mock: true`);
  assert.deepEqual(
    { plotId: result.plotId, status: result.status, hits: result.hits, checkedAt: result.checkedAt },
    { plotId: expected.plotId, status: expected.status, hits: expected.hits, checkedAt: expected.checkedAt },
    `Engine output mismatch for ${plot.id}`
  );

  counts[result.status] += 1;
  const hitSummary =
    result.hits.length > 0
      ? result.hits.map((h) => `${h.rule}:${h.status}`).join(', ')
      : 'clean';
  screenLines.push(
    `${plot.id} | ${plot.areaHa.toFixed(4)} ha | ${result.status} | ${hitSummary}`
  );
}

// Specific plot assertions
const p002 = expectedScreens.P002;
assert.equal(p002.status, 'yellow');
assert.deepEqual(
  p002.hits.map((h) => h.rule),
  ['R3', 'R4']
);

const p003 = expectedScreens.P003;
assert.equal(p003.status, 'red');
assert.equal(p003.hits[0].rule, 'R1');
assert.equal(p003.hits[0].hectares, 0.34);
assert.deepEqual(p003.hits[0].years, [2022]);

const p004 = plots.find((p) => p.id === 'P004');
const p007 = plots.find((p) => p.id === 'P007');
assert(p004 && p004.areaHa < 4, 'P004 must be strictly < 4 ha');
assert(p007 && p007.areaHa < 4, 'P007 must be strictly < 4 ha');

assert.equal(counts.green, 5, 'Expected 5 green plots');
assert.equal(counts.yellow, 1, 'Expected 1 yellow plot');
assert.equal(counts.red, 2, 'Expected 2 red plots');

// Lots & deliveries checks
assert.equal(lots.length, 2, 'Expected 2 lots');
for (const lot of lots) {
  assert.equal(lot.mock, true, `Lot ${lot.id} must have mock: true`);
  assert.equal(lot.buyerLabel, 'Pending cooperative confirmation (demo data)');
}
assert.deepEqual(lots[0].plotIds, ['P001', 'P004', 'P005', 'P006']);
assert.deepEqual(lots[1].plotIds, ['P003', 'P007']);

for (const delivery of deliveries) {
  assert.equal(delivery.mock, true, `Delivery ${delivery.id} must have mock: true`);
}
const p005 = plots.find((p) => p.id === 'P005');
const p005Delivered = deliveries
  .filter((d) => d.plotId === 'P005')
  .reduce((sum, d) => sum + d.kg, 0);
assert.equal(
  p005.yieldCapKg - p005Delivered,
  450,
  'P005 deliveries must leave exactly 450 kg remaining below cap'
);

console.log('fixtures ok (5 green, 1 yellow, 2 red; all mock: true)');
for (const line of screenLines) {
  console.log(`  ${line}`);
}
