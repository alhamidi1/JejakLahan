import { describe, expect, it } from 'vitest';
import type { Lot, Plot, ScreenResult } from '@/lib/rules/types';
import { WGS84_AUTHALIC_RADIUS_M } from './area';
import { buildLotExport, validateExportGeoJSON } from './export';

function makeRectPolygon(
  lonDeg: number,
  latDeg: number,
  widthMeters: number,
  heightMeters: number
): [number, number][] {
  const radPerMeterLat = 1 / WGS84_AUTHALIC_RADIUS_M;
  const dLatDeg = (heightMeters * radPerMeterLat * 180) / Math.PI;
  const latRad = (latDeg * Math.PI) / 180;
  const dLonDeg = (widthMeters * radPerMeterLat * 180) / (Math.PI * Math.cos(latRad));
  return [
    [Number(lonDeg.toFixed(6)), Number(latDeg.toFixed(6))],
    [Number((lonDeg + dLonDeg).toFixed(6)), Number(latDeg.toFixed(6))],
    [Number((lonDeg + dLonDeg).toFixed(6)), Number((latDeg + dLatDeg).toFixed(6))],
    [Number(lonDeg.toFixed(6)), Number((latDeg + dLatDeg).toFixed(6))],
    [Number(lonDeg.toFixed(6)), Number(latDeg.toFixed(6))],
  ];
}

const farms = [{ id: 'F1', name: 'Sumber Jaya (mock)' }];

const smallPlot: Plot = {
  id: 'P004',
  name: 'Plot Empat',
  farmId: 'F1',
  farmName: 'Sumber Jaya (mock)',
  areaHa: 2.4,
  mock: true,
  geometry: {
    type: 'Polygon',
    coordinates: [makeRectPolygon(104.15, -5.06, 200, 120)],
  },
};

const largePlot: Plot = {
  id: 'P001',
  name: 'Plot Satu',
  farmId: 'F1',
  farmName: 'Sumber Jaya (mock)',
  areaHa: 4.8,
  mock: true,
  geometry: {
    type: 'Polygon',
    coordinates: [makeRectPolygon(104.12, -5.05, 240, 200)],
  },
};

describe('lib/geo/export', () => {
  it('exports plots < 4 ha as Point + Area and >= 4 ha as Polygon rounded to <= 6 decimals with plotId & status', () => {
    const lot: Lot = {
      id: 'LOT-TEST-1',
      name: 'Test Lot',
      buyerLabel: 'Pending',
      plotIds: ['P004', 'P001'],
      mock: true,
    };

    const screensByPlotId: Record<string, ScreenResult> = {
      P004: { plotId: 'P004', status: 'green', hits: [], checkedAt: '2026-12-13' },
      P001: { plotId: 'P001', status: 'green', hits: [], checkedAt: '2026-12-13' },
    };

    const fc = buildLotExport(lot, [smallPlot, largePlot], farms, screensByPlotId);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(2);

    const smallFeature = fc.features[0];
    expect(smallFeature.geometry.type).toBe('Point');
    expect(smallFeature.properties.plotId).toBe('P004');
    expect(smallFeature.properties.status).toBe('green');
    expect(smallFeature.properties.Area).toBeLessThan(4);
    expect(smallFeature.properties.Area).toBeGreaterThan(2.3);
    expect(smallFeature.properties.ProducerCountry).toBe('ID');
    expect(smallFeature.properties.ProducerName).toBe('Sumber Jaya (mock)');

    const largeFeature = fc.features[1];
    expect(largeFeature.geometry.type).toBe('Polygon');
    expect(largeFeature.properties.plotId).toBe('P001');
    expect(largeFeature.properties.status).toBe('green');
    expect(largeFeature.properties.Area).toBeGreaterThanOrEqual(4);

    const validation = validateExportGeoJSON(fc);
    expect(validation.valid).toBe(true);
    expect(validation.checksFailed).toEqual([]);
  });

  it('rejects polygon with a hole (NO_HOLES)', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            plotId: 'P001',
            status: 'green',
            ProducerName: 'Sumber Jaya (mock)',
            ProducerCountry: 'ID',
            ProductionPlace: 'P001',
            Area: 5.0,
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [104.1, -5.1],
                [104.11, -5.1],
                [104.11, -5.09],
                [104.1, -5.09],
                [104.1, -5.1],
              ],
              [
                [104.102, -5.098],
                [104.104, -5.098],
                [104.104, -5.096],
                [104.102, -5.096],
                [104.102, -5.098],
              ],
            ],
          },
        },
      ],
    };

    const res = validateExportGeoJSON(fc);
    expect(res.valid).toBe(false);
    expect(res.checksFailed).toContain('NO_HOLES');
  });

  it('rejects self-intersecting bowtie polygon (NO_SELF_INTERSECTION)', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            plotId: 'P001',
            status: 'green',
            ProducerName: 'Sumber Jaya (mock)',
            ProducerCountry: 'ID',
            ProductionPlace: 'P001',
            Area: 5.0,
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [104.1, -5.1],
                [104.11, -5.09],
                [104.11, -5.1],
                [104.1, -5.09],
                [104.1, -5.1],
              ],
            ],
          },
        },
      ],
    };

    const res = validateExportGeoJSON(fc);
    expect(res.valid).toBe(false);
    expect(res.checksFailed).toContain('NO_SELF_INTERSECTION');
  });

  it('rejects coordinates with more than 6 decimals (MAX_6_DECIMALS)', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            plotId: 'P004',
            status: 'green',
            ProducerName: 'Sumber Jaya (mock)',
            ProducerCountry: 'ID',
            ProductionPlace: 'P004',
            Area: 2.5,
          },
          geometry: {
            type: 'Point',
            coordinates: [104.1234567, -5.05],
          },
        },
      ],
    };

    const res = validateExportGeoJSON(fc);
    expect(res.valid).toBe(false);
    expect(res.checksFailed).toContain('MAX_6_DECIMALS');
  });

  it('rejects Point with Area > 4 ha (POINT_AREA_LIMIT)', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            plotId: 'P001',
            status: 'green',
            ProducerName: 'Sumber Jaya (mock)',
            ProducerCountry: 'ID',
            ProductionPlace: 'P001',
            Area: 4.5,
          },
          geometry: {
            type: 'Point',
            coordinates: [104.123456, -5.05],
          },
        },
      ],
    };

    const res = validateExportGeoJSON(fc);
    expect(res.valid).toBe(false);
    expect(res.checksFailed).toContain('POINT_AREA_LIMIT');
  });

  it('throws from buildLotExport naming the failing check when input polygon has a hole', () => {
    const holePlot: Plot = {
      ...largePlot,
      geometry: {
        type: 'Polygon',
        coordinates: [
          largePlot.geometry.type === 'Polygon' ? largePlot.geometry.coordinates[0] : [],
          [
            [104.1205, -5.0495],
            [104.1206, -5.0495],
            [104.1206, -5.0494],
            [104.1205, -5.0494],
            [104.1205, -5.0495],
          ],
        ],
      },
    };
    const lot: Lot = {
      id: 'LOT-HOLE',
      name: 'Hole Lot',
      buyerLabel: 'Pending',
      plotIds: [holePlot.id],
      mock: true,
    };
    expect(() => buildLotExport(lot, [holePlot], farms)).toThrow(/NO_HOLES/);
  });
});
