// Canonical rule and domain types. Normative rules live in docs/build/03-rules.md.

export type PlotStatus = 'green' | 'yellow' | 'red';

export type RuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5';

export const FARM_PHOTO_CLASSES = [
  'coffee under shade',
  'cocoa under shade',
  'open farm',
] as const;

export const NON_FARM_PHOTO_CLASSES = [
  'forest',
  'bare land',
  'not a farm',
] as const;

export const PHOTO_CLASSES = [
  ...FARM_PHOTO_CLASSES,
  ...NON_FARM_PHOTO_CLASSES,
] as const;

export type PhotoClass = (typeof PHOTO_CLASSES)[number];

export type ErrorKind = 'error' | 'timeout' | 'empty' | 'rate_limit' | 'missing_key';

export interface SourceResult<T> {
  ok: boolean;
  data: T | null;
  source: string;
  version?: string;
  checkedAt: string;
  error?: string;
  errorKind?: ErrorKind;
}

export interface LossRow {
  yr: number;
  ha: number;
}

export interface LossData {
  rows: LossRow[];
}

export interface BaselineData {
  treeCover2000Ha: number;
  loss2001To2020Ha: number;
}

export interface LegalRow {
  state_forest?: string | null;
  iucn_cat?: string | null;
  ha: number;
}

export interface LegalData {
  rows: LegalRow[];
}

export interface AlertRow {
  d: string;
  c: string;
  ha: number;
  explained?: boolean;
}

export interface AlertsData {
  rows: AlertRow[];
}

export interface PhotoData {
  class: string;
  reason: string;
  visible_evidence: string;
  capturedAt: string;
  uploadedAt?: string;
}

export interface SourceBundle {
  loss: SourceResult<LossData>;
  baseline: SourceResult<BaselineData>;
  legal: SourceResult<LegalData>;
  alerts: SourceResult<AlertsData>;
  photo?: SourceResult<PhotoData>;
}

export interface SbtnCited {
  classification: string;
  natural: boolean;
  source: string;
  version: string;
  checkedAt: string;
  note: string;
}

export type GeoJsonPosition = [number, number] | [number, number, number];

export interface GeoJsonPoint {
  type: 'Point';
  coordinates: GeoJsonPosition;
}

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: GeoJsonPosition[][];
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: GeoJsonPosition[][][];
}

export type GeoJsonGeometry = GeoJsonPoint | GeoJsonPolygon | GeoJsonMultiPolygon;

export interface Plot {
  id: string;
  name: string;
  farmId: string;
  farmName: string;
  areaHa: number;
  geometry: GeoJsonGeometry;
  mock: true;
  hasFarmRecord?: boolean;
  yieldCapKg?: number;
  sbtnCited?: SbtnCited;
}

export interface Lot {
  id: string;
  name: string;
  buyerLabel: string;
  plotIds: string[];
  mock: true;
}

export interface Delivery {
  id: string;
  plotId: string;
  lotId?: string;
  kg: number;
  deliveredAt: string;
  mock: true;
}

export interface RuleHit {
  rule: RuleId;
  status: PlotStatus;
  reason: string;
  source: string;
  version?: string;
  checkedAt: string;
  window?: string;
  hectares?: number;
  years?: number[];
  cleared?: boolean;
  photoClass?: PhotoClass;
  photoReason?: string;
  photoCapturedAt?: string;
  photoUnavailable?: boolean;
}

export interface ScreenResult {
  plotId: string;
  status: PlotStatus;
  hits: RuleHit[];
  checkedAt: string;
}
