'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getStatusPresentation } from '@/lib/format/status';
import { roundCoord } from '@/lib/geo/area';
import { computePlotsBounds, getGeometryCentroid, type LngLatBoundsTuple } from '@/lib/geo/bounds';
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
  enable3D?: boolean;
}

const DEFAULT_CENTER: [number, number] = [104.22, -5.08];
const UNSCREENED_COLOR = '#6c776e';
const ALL_PLOTS_FIT_PADDING = { top: 76, right: 44, bottom: 56, left: 44 };
const SELECTED_PLOT_MAX_ZOOM = 16;
const SELECTED_PLOT_FALLBACK_ZOOM = 15.5;
const SELECTED_PLOT_FIT_PADDING_DESKTOP = { top: 88, right: 64, bottom: 72, left: 64 };
const SELECTED_PLOT_FIT_PADDING_MOBILE = { top: 48, right: 44, bottom: 64, left: 44 };

function getSelectedPlotPadding() {
  return typeof window !== 'undefined' && window.innerWidth < 900
    ? SELECTED_PLOT_FIT_PADDING_MOBILE
    : SELECTED_PLOT_FIT_PADDING_DESKTOP;
}

function hasNonZeroSpan(bounds: LngLatBoundsTuple): boolean {
  return bounds[0][0] < bounds[1][0] || bounds[0][1] < bounds[1][1];
}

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
      const badgeLabel = presentation ? presentation.displayLabel : 'Not checked yet';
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
  enable3D = false,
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
      const startPlotBounds = startPlot ? computePlotsBounds([startPlot]) : null;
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
            'terrain-dem': {
              type: 'raster-dem',
              tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
              tileSize: 256,
              maxzoom: 14,
              encoding: 'terrarium',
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
          ? startPlotBounds && hasNonZeroSpan(startPlotBounds)
            ? {
                bounds: startPlotBounds,
                fitBoundsOptions: {
                  padding: getSelectedPlotPadding(),
                  maxZoom: SELECTED_PLOT_MAX_ZOOM,
                },
              }
            : {
                center: getGeometryCentroid(startPlot.geometry),
                zoom: SELECTED_PLOT_FALLBACK_ZOOM,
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

        if (startPlot && startPlotBounds && hasNonZeroSpan(startPlotBounds)) {
          mapInstance.fitBounds(startPlotBounds, {
            padding: getSelectedPlotPadding(),
            maxZoom: SELECTED_PLOT_MAX_ZOOM,
            duration: 0,
          });
        } else if (!startPlot && initialBounds) {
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
        const plotBounds = computePlotsBounds([target]);
        if (plotBounds && hasNonZeroSpan(plotBounds)) {
          map.fitBounds(plotBounds, {
            padding: getSelectedPlotPadding(),
            maxZoom: SELECTED_PLOT_MAX_ZOOM,
            essential: true,
          });
        } else {
          map.flyTo({
            center: getGeometryCentroid(target.geometry),
            zoom: SELECTED_PLOT_FALLBACK_ZOOM,
            essential: true,
          });
        }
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
        zoom: Math.min(PLOT_ZOOM.min, SELECTED_PLOT_MAX_ZOOM),
        essential: true,
      });
    }
  }, [mapReady, drawMode, draftCorners]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    try {
      if (enable3D) {
        map.setTerrain({ source: 'terrain-dem', exaggeration: 1.45 });
        map.easeTo({ pitch: 56, bearing: -18, duration: 900 });
      } else {
        map.setTerrain(null);
        map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
      }
    } catch {
      // Fallback safely if WebGL DEM isn't supported
    }
  }, [mapReady, enable3D]);

  return (
    <div className={styles.mapFrame}>
      <div
        ref={containerRef}
        className={styles.mapCanvas}
        aria-label="Satellite map of smallholder coffee plots"
      />

      <div className={styles.bottomHud}>
        <div className={styles.statusOverlay}>
          <span className={styles.demoBadge}>Demo data</span>
          <span className={styles.modeChip}>
            {drawMode
              ? 'Tap the map to add each corner of the plot'
              : `${plots.length} plots`}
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
