'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getStatusPresentation } from '@/lib/format/status';
import { roundCoord } from '@/lib/geo/area';
import { computePlotsBounds, getGeometryCentroid } from '@/lib/geo/bounds';
import type { GeoJsonGeometry, Plot, ScreenResult } from '@/lib/rules/types';
import {
  DASHBOARD_ZOOM,
  ESRI_ATTRIBUTION,
  ESRI_TILE_URL,
  PLOT_ZOOM,
} from '@/lib/sources/esri';
import styles from './MapView.module.css';

export interface MapViewProps {
  plots: Plot[];
  screensByPlotId: Record<string, ScreenResult>;
  selectedPlotId: string | null;
  zoomToSelected?: boolean;
  zoomRequestVersion?: number;
  onSelectPlot: (plotId: string) => void;
  drawMode: boolean;
  draftCorners: Array<[number, number]>;
  onAddCorner?: (coord: [number, number]) => void;
  fitAllVersion?: number;
}

const DEFAULT_CENTER: [number, number] = [104.22, -5.08];
const UNSCREENED_COLOR = '#6c776e';
const ALL_PLOTS_FIT_PADDING = { top: 76, right: 44, bottom: 56, left: 44 };

function buildPlotsFeatureCollection(
  plots: Plot[],
  screensByPlotId: Record<string, ScreenResult>,
  selectedPlotId: string | null
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: plots.map((plot) => {
      const screen = screensByPlotId[plot.id];
      const presentation = screen ? getStatusPresentation(screen) : null;
      const colorHex = presentation ? presentation.mapHex : UNSCREENED_COLOR;
      const badgeLabel = presentation ? presentation.badgeLabel : 'Unscreened';
      return {
        type: 'Feature',
        id: plot.id,
        properties: {
          plotId: plot.id,
          name: plot.name,
          colorHex,
          badgeLabel,
          selected: plot.id === selectedPlotId,
        },
        geometry: plot.geometry as GeoJSON.Geometry,
      };
    }),
  };
}

function buildDraftFeatureCollection(
  corners: Array<[number, number]>
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = corners.map((coord, idx) => ({
    type: 'Feature',
    properties: { kind: 'corner', index: idx + 1 },
    geometry: { type: 'Point', coordinates: coord },
  }));

  if (corners.length >= 2) {
    const lineCoords =
      corners.length >= 3 ? [...corners, corners[0]] : [...corners];
    features.push({
      type: 'Feature',
      properties: { kind: 'line' },
      geometry: { type: 'LineString', coordinates: lineCoords },
    });
  }

  if (corners.length >= 3) {
    features.push({
      type: 'Feature',
      properties: { kind: 'polygon' },
      geometry: { type: 'Polygon', coordinates: [[...corners, corners[0]]] },
    });
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

export function MapView({
  plots,
  screensByPlotId,
  selectedPlotId,
  zoomToSelected = true,
  zoomRequestVersion = 0,
  onSelectPlot,
  drawMode,
  draftCorners,
  onAddCorner,
  fitAllVersion = 0,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const drawModeRef = useRef(drawMode);
  drawModeRef.current = drawMode;

  const onSelectPlotRef = useRef(onSelectPlot);
  onSelectPlotRef.current = onSelectPlot;

  const onAddCornerRef = useRef(onAddCorner);
  onAddCornerRef.current = onAddCorner;

  const initialPlotsRef = useRef(plots);
  const initialScreensRef = useRef(screensByPlotId);
  const initialSelectedRef = useRef(selectedPlotId);
  const initialZoomToSelectedRef = useRef(zoomToSelected);
  const initialCornersRef = useRef(draftCorners);

  const allPlotsBounds = useMemo(() => computePlotsBounds(plots), [plots]);

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    let mapInstance: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    async function initMap() {
      const maplibre = await import('maplibre-gl');
      if (cancelled || !container) return;

      maplibre.setWorkerUrl('/maplibre-gl-worker.js');

      const startPlot =
        initialZoomToSelectedRef.current && initialSelectedRef.current
          ? initialPlotsRef.current.find((p) => p.id === initialSelectedRef.current)
          : undefined;
      const initialBounds = computePlotsBounds(initialPlotsRef.current);

      mapInstance = new maplibre.Map({
        container,
        style: {
          version: 8,
          sources: {
            'esri-world-imagery': {
              type: 'raster',
              tiles: [ESRI_TILE_URL],
              tileSize: 256,
              maxzoom: 18,
              attribution: ESRI_ATTRIBUTION,
            },
          },
          layers: [
            {
              id: 'esri-world-imagery-layer',
              type: 'raster',
              source: 'esri-world-imagery',
            },
          ],
        },
        ...(startPlot
          ? {
              center: getGeometryCentroid(startPlot.geometry),
              zoom: PLOT_ZOOM.default,
            }
          : initialBounds
            ? {
                bounds: initialBounds,
                fitBoundsOptions: {
                  padding: ALL_PLOTS_FIT_PADDING,
                  maxZoom: DASHBOARD_ZOOM.max,
                },
              }
            : {
                center: DEFAULT_CENTER,
                zoom: DASHBOARD_ZOOM.default,
              }),
        minZoom: 4,
        maxZoom: 19,
        attributionControl: false,
      });

      mapInstance.addControl(new maplibre.NavigationControl({ showCompass: false }), 'bottom-right');

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          mapInstance?.resize();
        });
        resizeObserver.observe(container);
      }

      mapInstance.on('load', () => {
        if (!mapInstance || cancelled) return;

        mapInstance.addSource('plots-source', {
          type: 'geojson',
          data: buildPlotsFeatureCollection(
            initialPlotsRef.current,
            initialScreensRef.current,
            initialSelectedRef.current
          ),
        });

        mapInstance.addLayer({
          id: 'plots-fill',
          type: 'fill',
          source: 'plots-source',
          paint: {
            'fill-color': ['get', 'colorHex'],
            'fill-opacity': ['case', ['boolean', ['get', 'selected'], false], 0.48, 0.34],
          },
        });

        mapInstance.addLayer({
          id: 'plots-outline',
          type: 'line',
          source: 'plots-source',
          paint: {
            'line-color': [
              'case',
              ['boolean', ['get', 'selected'], false],
              '#ffffff',
              ['get', 'colorHex'],
            ],
            'line-width': ['case', ['boolean', ['get', 'selected'], false], 3, 2],
          },
        });

        mapInstance.addSource('draw-source', {
          type: 'geojson',
          data: buildDraftFeatureCollection(initialCornersRef.current),
        });

        mapInstance.addLayer({
          id: 'draw-fill',
          type: 'fill',
          source: 'draw-source',
          filter: ['==', ['get', 'kind'], 'polygon'],
          paint: {
            'fill-color': '#38bdf8',
            'fill-opacity': 0.28,
          },
        });

        mapInstance.addLayer({
          id: 'draw-line',
          type: 'line',
          source: 'draw-source',
          filter: ['==', ['get', 'kind'], 'line'],
          paint: {
            'line-color': '#ffffff',
            'line-width': 2.5,
            'line-dasharray': [2, 1.5],
          },
        });

        mapInstance.addLayer({
          id: 'draw-points',
          type: 'circle',
          source: 'draw-source',
          filter: ['==', ['get', 'kind'], 'corner'],
          paint: {
            'circle-radius': 6,
            'circle-color': '#ffffff',
            'circle-stroke-color': '#1b4d33',
            'circle-stroke-width': 2.5,
          },
        });

        mapInstance.on('mouseenter', 'plots-fill', () => {
          if (mapInstance && !drawModeRef.current) {
            mapInstance.getCanvas().style.cursor = 'pointer';
          }
        });

        mapInstance.on('mouseleave', 'plots-fill', () => {
          if (mapInstance) {
            mapInstance.getCanvas().style.cursor = drawModeRef.current ? 'crosshair' : '';
          }
        });

        mapInstance.on('click', (event: MapMouseEvent) => {
          if (!mapInstance) return;
          if (drawModeRef.current) {
            onAddCornerRef.current?.([
              roundCoord(event.lngLat.lng, 6),
              roundCoord(event.lngLat.lat, 6),
            ]);
            return;
          }

          const hits = mapInstance.queryRenderedFeatures(event.point, {
            layers: ['plots-fill'],
          });
          if (hits.length > 0) {
            const clickedPlotId = hits[0].properties?.plotId;
            if (typeof clickedPlotId === 'string' && clickedPlotId.length > 0) {
              onSelectPlotRef.current(clickedPlotId);
            }
          }
        });

        if (!startPlot && initialBounds) {
          mapInstance.fitBounds(initialBounds, {
            padding: ALL_PLOTS_FIT_PADDING,
            maxZoom: DASHBOARD_ZOOM.max,
            duration: 0,
          });
        }

        mapRef.current = mapInstance;
        setMapReady(true);
      });
    }

    initMap();

    return () => {
      cancelled = true;
      setMapReady(false);
      resizeObserver?.disconnect();
      if (mapInstance) {
        mapInstance.remove();
      }
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const source = map.getSource('plots-source') as GeoJSONSource | undefined;
    if (source) {
      source.setData(buildPlotsFeatureCollection(plots, screensByPlotId, selectedPlotId));
    }
  }, [mapReady, plots, screensByPlotId, selectedPlotId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const source = map.getSource('draw-source') as GeoJSONSource | undefined;
    if (source) {
      source.setData(buildDraftFeatureCollection(draftCorners));
    }
  }, [mapReady, draftCorners]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.getCanvas().style.cursor = drawMode ? 'crosshair' : '';
  }, [mapReady, drawMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || drawMode) return;

    if (selectedPlotId && zoomToSelected) {
      const target = plots.find((p) => p.id === selectedPlotId);
      if (target) {
        map.flyTo({
          center: getGeometryCentroid(target.geometry),
          zoom: PLOT_ZOOM.default,
          essential: true,
        });
      }
    } else if (!selectedPlotId && allPlotsBounds) {
      map.fitBounds(allPlotsBounds, {
        padding: ALL_PLOTS_FIT_PADDING,
        maxZoom: DASHBOARD_ZOOM.max,
        essential: true,
      });
    }
  }, [mapReady, drawMode, selectedPlotId, zoomToSelected, zoomRequestVersion, plots, allPlotsBounds, fitAllVersion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !drawMode) return;

    if (draftCorners.length === 1) {
      map.flyTo({
        center: draftCorners[0],
        zoom: PLOT_ZOOM.min,
        essential: true,
      });
    }
  }, [mapReady, drawMode, draftCorners]);

  return (
    <div className={styles.mapFrame}>
      <div
        ref={containerRef}
        className={styles.mapCanvas}
        aria-label="Satellite map of smallholder coffee plots"
      />

      <div className={styles.bottomHud}>
        <div className={styles.statusOverlay}>
          <span className={styles.demoBadge}>demo data</span>
          <span className={styles.modeChip}>
            {drawMode
              ? 'Tap map to add corners'
              : `${plots.length} plots · z${selectedPlotId ? `${PLOT_ZOOM.min}–${PLOT_ZOOM.max}` : `${DASHBOARD_ZOOM.min}–${DASHBOARD_ZOOM.max}`}`}
          </span>
        </div>

        <div className={styles.attributionBar} data-testid="esri-attribution">
          {ESRI_ATTRIBUTION}
        </div>
      </div>
    </div>
  );
}

export default MapView;
