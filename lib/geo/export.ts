// EU-shaped GeoJSON geometry export and validation (T17; G2, G3, G11).

import type {
  GeoJsonGeometry,
  GeoJsonMultiPolygon,
  GeoJsonPoint,
  GeoJsonPolygon,
  GeoJsonPosition,
  Lot,
  Plot,
  PlotStatus,
  ScreenResult,
} from '@/lib/rules/types';
import { computeCentroid, computePolygonAreaHa, roundCoord } from './area';

export type ExportCheckName =
  | 'REQUIRED_PROPERTIES'
  | 'MAX_6_DECIMALS'
  | 'NO_HOLES'
  | 'RING_CLOSED'
  | 'NO_SELF_INTERSECTION'
  | 'POINT_AREA_LIMIT';

export type ExportPlotStatus = PlotStatus | 'unscreened';

export interface ExportProperties {
  plotId: string;
  status: ExportPlotStatus;
  ProducerName: string;
  ProducerCountry: string;
  ProductionPlace: string;
  Area: number;
}

export interface ExportFeature {
  type: 'Feature';
  properties: ExportProperties;
  geometry: GeoJsonPoint | GeoJsonPolygon | GeoJsonMultiPolygon;
}

export interface ExportFeatureCollection {
  type: 'FeatureCollection';
  features: ExportFeature[];
}

export interface ExportValidationError {
  featureIndex: number;
  check: ExportCheckName;
  message: string;
}

export interface ExportValidationResult {
  valid: boolean;
  errors: ExportValidationError[];
  checksFailed: ExportCheckName[];
}

export interface FarmRecord {
  id: string;
  name: string;
}

function hasAtMost6Decimals(val: number): boolean {
  if (!Number.isFinite(val)) return false;
  return Math.abs(val * 1e6 - Math.round(val * 1e6)) < 1e-5;
}

function collectScalars(coords: unknown, out: number[]): boolean {
  if (!Array.isArray(coords)) return false;
  if (coords.length === 0) return true;
  if (typeof coords[0] === 'number') {
    for (const item of coords) {
      if (typeof item !== 'number') return false;
      out.push(item);
    }
    return true;
  }
  for (const child of coords) {
    if (!collectScalars(child, out)) return false;
  }
  return true;
}

function orient2d(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number,
  eps: number
): boolean {
  return (
    px >= Math.min(ax, bx) - eps &&
    px <= Math.max(ax, bx) + eps &&
    py >= Math.min(ay, by) - eps &&
    py <= Math.max(ay, by) + eps
  );
}

function segmentsIntersect(
  a: GeoJsonPosition,
  b: GeoJsonPosition,
  c: GeoJsonPosition,
  d: GeoJsonPosition
): boolean {
  const [ax, ay] = a;
  const [bx, by] = b;
  const [cx, cy] = c;
  const [dx, dy] = d;

  // Quick bounding-box rejection
  if (
    Math.max(ax, bx) < Math.min(cx, dx) ||
    Math.max(cx, dx) < Math.min(ax, bx) ||
    Math.max(ay, by) < Math.min(cy, dy) ||
    Math.max(cy, dy) < Math.min(ay, by)
  ) {
    return false;
  }

  const eps = 1e-12;
  const o1 = orient2d(ax, ay, bx, by, cx, cy);
  const o2 = orient2d(ax, ay, bx, by, dx, dy);
  const o3 = orient2d(cx, cy, dx, dy, ax, ay);
  const o4 = orient2d(cx, cy, dx, dy, bx, by);

  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
      ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) {
    return true;
  }

  if (Math.abs(o1) <= eps && onSegment(ax, ay, bx, by, cx, cy, eps)) return true;
  if (Math.abs(o2) <= eps && onSegment(ax, ay, bx, by, dx, dy, eps)) return true;
  if (Math.abs(o3) <= eps && onSegment(cx, cy, dx, dy, ax, ay, eps)) return true;
  if (Math.abs(o4) <= eps && onSegment(cx, cy, dx, dy, bx, by, eps)) return true;

  return false;
}

function ringHasSelfIntersection(ring: readonly GeoJsonPosition[]): boolean {
  const edgeCount = ring.length - 1;
  if (edgeCount < 3) return false;

  for (let i = 0; i < edgeCount; i++) {
    for (let j = i + 1; j < edgeCount; j++) {
      // Skip adjacent edges (including closing edge and first edge)
      if (j === i + 1) continue;
      if (i === 0 && j === edgeCount - 1) continue;
      if (segmentsIntersect(ring[i], ring[i + 1], ring[j], ring[j + 1])) {
        return true;
      }
    }
  }
  return false;
}

function validateRing(
  ring: readonly GeoJsonPosition[],
  featureIndex: number,
  errors: ExportValidationError[]
): void {
  if (
    ring.length < 4 ||
    ring[0][0] !== ring[ring.length - 1][0] ||
    ring[0][1] !== ring[ring.length - 1][1]
  ) {
    errors.push({
      featureIndex,
      check: 'RING_CLOSED',
      message: `Feature ${featureIndex}: polygon ring must have >= 4 positions with identical first and last position`,
    });
    return;
  }

  if (ringHasSelfIntersection(ring)) {
    errors.push({
      featureIndex,
      check: 'NO_SELF_INTERSECTION',
      message: `Feature ${featureIndex}: polygon ring self-intersects`,
    });
  }
}

export function validateExportGeoJSON(fc: unknown): ExportValidationResult {
  const errors: ExportValidationError[] = [];

  if (
    !fc ||
    typeof fc !== 'object' ||
    (fc as { type?: unknown }).type !== 'FeatureCollection' ||
    !Array.isArray((fc as { features?: unknown }).features)
  ) {
    errors.push({
      featureIndex: -1,
      check: 'REQUIRED_PROPERTIES',
      message: 'Input must be a GeoJSON FeatureCollection with a features array',
    });
    return {
      valid: false,
      errors,
      checksFailed: ['REQUIRED_PROPERTIES'],
    };
  }

  const features = (fc as { features: unknown[] }).features;

  features.forEach((rawFeature, featureIndex) => {
    const feature = rawFeature as {
      type?: unknown;
      properties?: Record<string, unknown>;
      geometry?: GeoJsonGeometry;
    };

    const props = feature?.properties ?? {};
    const hasPlotId =
      typeof props.plotId === 'string' && props.plotId.trim().length > 0;
    const hasValidStatus =
      props.status === 'green' ||
      props.status === 'yellow' ||
      props.status === 'red' ||
      props.status === 'unscreened';
    const hasProducerName =
      typeof props.ProducerName === 'string' && props.ProducerName.trim().length > 0;
    const hasProducerCountry =
      typeof props.ProducerCountry === 'string' && props.ProducerCountry.trim().length > 0;
    const hasProductionPlace =
      typeof props.ProductionPlace === 'string' && props.ProductionPlace.trim().length > 0;
    const areaVal = props.Area;
    const hasValidArea =
      typeof areaVal === 'number' && Number.isFinite(areaVal) && areaVal > 0;

    if (
      !hasPlotId ||
      !hasValidStatus ||
      !hasProducerName ||
      !hasProducerCountry ||
      !hasProductionPlace ||
      !hasValidArea
    ) {
      errors.push({
        featureIndex,
        check: 'REQUIRED_PROPERTIES',
        message: `Feature ${featureIndex}: missing or invalid required properties (plotId, status, ProducerName, ProducerCountry, ProductionPlace, positive Area)`,
      });
    }

    const geometry = feature?.geometry;
    if (!geometry || typeof geometry !== 'object' || !('coordinates' in geometry)) {
      errors.push({
        featureIndex,
        check: 'REQUIRED_PROPERTIES',
        message: `Feature ${featureIndex}: missing geometry`,
      });
      return;
    }

    const scalars: number[] = [];
    const coordsValid = collectScalars(geometry.coordinates, scalars);
    if (!coordsValid || scalars.length === 0 || !scalars.every(hasAtMost6Decimals)) {
      errors.push({
        featureIndex,
        check: 'MAX_6_DECIMALS',
        message: `Feature ${featureIndex}: all coordinates must have at most 6 decimal places`,
      });
    }

    if (geometry.type === 'Point') {
      if (!hasValidArea || (areaVal as number) > 4) {
        errors.push({
          featureIndex,
          check: 'POINT_AREA_LIMIT',
          message: `Feature ${featureIndex}: Point geometry requires 0 < Area <= 4 ha`,
        });
      }
      return;
    }

    if (hasValidArea && (areaVal as number) < 4) {
      errors.push({
        featureIndex,
        check: 'POINT_AREA_LIMIT',
        message: `Feature ${featureIndex}: plots under 4 ha must export as Point geometry`,
      });
    }

    if (geometry.type === 'Polygon') {
      if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) {
        errors.push({
          featureIndex,
          check: 'RING_CLOSED',
          message: `Feature ${featureIndex}: Polygon must contain an outer ring`,
        });
        return;
      }
      if (geometry.coordinates.length > 1) {
        errors.push({
          featureIndex,
          check: 'NO_HOLES',
          message: `Feature ${featureIndex}: Polygon contains ${geometry.coordinates.length - 1} hole(s); EU export rejects polygons with holes`,
        });
      }
      for (const ring of geometry.coordinates) {
        validateRing(ring, featureIndex, errors);
      }
      return;
    }

    if (geometry.type === 'MultiPolygon') {
      if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) {
        errors.push({
          featureIndex,
          check: 'RING_CLOSED',
          message: `Feature ${featureIndex}: MultiPolygon must contain at least one polygon`,
        });
        return;
      }
      for (const poly of geometry.coordinates) {
        if (poly.length > 1) {
          errors.push({
            featureIndex,
            check: 'NO_HOLES',
            message: `Feature ${featureIndex}: MultiPolygon contains a polygon with holes`,
          });
        }
        for (const ring of poly) {
          validateRing(ring, featureIndex, errors);
        }
      }
    }
  });

  const checksFailed = Array.from(new Set(errors.map((e) => e.check)));
  return {
    valid: errors.length === 0,
    errors,
    checksFailed,
  };
}

function roundPosition(pos: GeoJsonPosition): [number, number] {
  return [roundCoord(pos[0], 6), roundCoord(pos[1], 6)];
}

function roundRing(ring: readonly GeoJsonPosition[]): [number, number][] {
  return ring.map(roundPosition);
}

function computeGeometryAreaHa(geometry: GeoJsonGeometry, fallbackAreaHa: number): number {
  if (geometry.type === 'Polygon') {
    return computePolygonAreaHa(geometry.coordinates[0] ?? []);
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.reduce(
      (sum, poly) => sum + computePolygonAreaHa(poly[0] ?? []),
      0
    );
  }
  return fallbackAreaHa;
}

export function buildLotExport(
  lot: Lot,
  plots: Plot[],
  farms: FarmRecord[] = [],
  screensByPlotId: Record<string, ScreenResult> = {}
): ExportFeatureCollection {
  const plotMap = new Map(plots.map((p) => [p.id, p]));
  const farmMap = new Map(farms.map((f) => [f.id, f]));

  const features: ExportFeature[] = lot.plotIds.map((plotId) => {
    const plot = plotMap.get(plotId);
    if (!plot) {
      throw new Error(`Lot ${lot.id} references unknown plot ${plotId}`);
    }

    const farm = farmMap.get(plot.farmId);
    const screen = screensByPlotId[plot.id];
    const plotStatus: ExportPlotStatus = screen?.status ?? 'unscreened';
    const areaHa = Number(computeGeometryAreaHa(plot.geometry, plot.areaHa).toFixed(4));

    let geometry: GeoJsonPoint | GeoJsonPolygon | GeoJsonMultiPolygon;
    if (areaHa < 4) {
      if (plot.geometry.type === 'Point') {
        geometry = {
          type: 'Point',
          coordinates: roundPosition(plot.geometry.coordinates),
        };
      } else if (plot.geometry.type === 'Polygon') {
        const [cx, cy] = computeCentroid(plot.geometry.coordinates[0] ?? []);
        geometry = {
          type: 'Point',
          coordinates: [roundCoord(cx, 6), roundCoord(cy, 6)],
        };
      } else {
        const [cx, cy] = computeCentroid(plot.geometry.coordinates[0]?.[0] ?? []);
        geometry = {
          type: 'Point',
          coordinates: [roundCoord(cx, 6), roundCoord(cy, 6)],
        };
      }
    } else if (plot.geometry.type === 'Polygon') {
      geometry = {
        type: 'Polygon',
        coordinates: plot.geometry.coordinates.map(roundRing),
      };
    } else if (plot.geometry.type === 'MultiPolygon') {
      geometry = {
        type: 'MultiPolygon',
        coordinates: plot.geometry.coordinates.map((poly) => poly.map(roundRing)),
      };
    } else {
      geometry = {
        type: 'Point',
        coordinates: roundPosition(plot.geometry.coordinates),
      };
    }

    return {
      type: 'Feature',
      properties: {
        plotId: plot.id,
        status: plotStatus,
        ProducerName: farm?.name ?? plot.farmName,
        ProducerCountry: 'ID',
        ProductionPlace: `${plot.id} - ${plot.name}`,
        Area: areaHa,
      },
      geometry,
    };
  });

  const fc: ExportFeatureCollection = {
    type: 'FeatureCollection',
    features,
  };

  const validation = validateExportGeoJSON(fc);
  if (!validation.valid) {
    throw new Error(
      `Export validation failed (${validation.checksFailed.join(', ')}): ${validation.errors
        .map((e) => e.message)
        .join('; ')}`
    );
  }

  return fc;
}
