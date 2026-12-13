// Typed fixture loaders for offline/cached demo mode. Every record carries mock: true.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import deliveriesJson from '../fixtures/deliveries.json';
import expectedScreensJson from '../fixtures/expected-screens.json';
import farmsJson from '../fixtures/farms.json';
import lotsJson from '../fixtures/lots.json';
import p001Cache from '../fixtures/source-cache/P001.json';
import p002Cache from '../fixtures/source-cache/P002.json';
import p003Cache from '../fixtures/source-cache/P003.json';
import p004Cache from '../fixtures/source-cache/P004.json';
import p005Cache from '../fixtures/source-cache/P005.json';
import p006Cache from '../fixtures/source-cache/P006.json';
import p007Cache from '../fixtures/source-cache/P007.json';
import p008Cache from '../fixtures/source-cache/P008.json';
import type {
  Delivery,
  GeoJsonGeometry,
  Lot,
  Plot,
  SbtnCited,
  ScreenResult,
  SourceBundle,
} from './rules/types';

export interface Farm {
  id: string;
  name: string;
  producerName: string;
  region: string;
  country: string;
  mock: true;
}

export interface PlotFeatureProperties {
  id: string;
  name: string;
  farmId: string;
  farmName: string;
  areaHa: number;
  hasFarmRecord?: boolean;
  yieldCapKg?: number;
  mock: true;
  sbtnCited?: SbtnCited;
}

export interface PlotFeature {
  type: 'Feature';
  id: string;
  mock: true;
  properties: PlotFeatureProperties;
  geometry: GeoJsonGeometry;
}

export interface PlotFeatureCollection {
  type: 'FeatureCollection';
  mock: true;
  features: PlotFeature[];
}

export interface SourceCacheRecord {
  plotId: string;
  recordedAt: string;
  mock: true;
  bundle: SourceBundle;
}

export type ExpectedScreenRecord = ScreenResult & { mock: true };

export const FIXTURE_RECORDED_AT = '2026-12-13';

const SOURCE_CACHE_MAP: Record<string, SourceCacheRecord> = {
  P001: p001Cache as SourceCacheRecord,
  P002: p002Cache as SourceCacheRecord,
  P003: p003Cache as SourceCacheRecord,
  P004: p004Cache as SourceCacheRecord,
  P005: p005Cache as SourceCacheRecord,
  P006: p006Cache as SourceCacheRecord,
  P007: p007Cache as SourceCacheRecord,
  P008: p008Cache as SourceCacheRecord,
};

export function loadFarms(): Farm[] {
  return farmsJson as Farm[];
}

let cachedPlotsFc: PlotFeatureCollection | null = null;

export function loadPlotsFeatureCollection(): PlotFeatureCollection {
  if (!cachedPlotsFc) {
    const filePath = path.resolve(process.cwd(), 'fixtures', 'plots.geojson');
    cachedPlotsFc = JSON.parse(
      readFileSync(filePath, 'utf8')
    ) as PlotFeatureCollection;
  }
  return cachedPlotsFc;
}

export function loadPlots(): Plot[] {
  const fc = loadPlotsFeatureCollection();
  return fc.features.map((feature) => ({
    id: feature.properties.id,
    name: feature.properties.name,
    farmId: feature.properties.farmId,
    farmName: feature.properties.farmName,
    areaHa: feature.properties.areaHa,
    geometry: feature.geometry,
    mock: feature.properties.mock,
    hasFarmRecord: feature.properties.hasFarmRecord,
    yieldCapKg: feature.properties.yieldCapKg,
    sbtnCited: feature.properties.sbtnCited,
  }));
}

export function getPlotById(plotId: string): Plot | undefined {
  return loadPlots().find((plot) => plot.id === plotId);
}

export function loadLots(): Lot[] {
  return lotsJson as Lot[];
}

export function getLotById(lotId: string): Lot | undefined {
  return loadLots().find((lot) => lot.id === lotId);
}

export function loadDeliveries(): Delivery[] {
  return deliveriesJson as Delivery[];
}

export function getDeliveriesForPlot(plotId: string): Delivery[] {
  return loadDeliveries().filter((delivery) => delivery.plotId === plotId);
}

export function loadSourceCacheRecord(
  plotId: string
): SourceCacheRecord | undefined {
  return SOURCE_CACHE_MAP[plotId];
}

export function loadSourceBundle(plotId: string): SourceBundle | undefined {
  return SOURCE_CACHE_MAP[plotId]?.bundle;
}

export function loadAllSourceBundles(): Record<string, SourceBundle> {
  const bundles: Record<string, SourceBundle> = {};
  for (const [plotId, record] of Object.entries(SOURCE_CACHE_MAP)) {
    bundles[plotId] = record.bundle;
  }
  return bundles;
}

export function loadExpectedScreens(): Record<string, ExpectedScreenRecord> {
  return expectedScreensJson as Record<string, ExpectedScreenRecord>;
}

export function getExpectedScreen(
  plotId: string
): ExpectedScreenRecord | undefined {
  return loadExpectedScreens()[plotId];
}
