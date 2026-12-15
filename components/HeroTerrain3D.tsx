'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getStatusStyle, getStatusLabelByLang } from '@/lib/format/status';
import { getGeometryCentroid } from '@/lib/geo/bounds';
import type { RealPlot } from '@/lib/data/seed';
import type { ScreenResult } from '@/lib/rules/types';
import { ESRI_ATTRIBUTION, ESRI_TILE_URL } from '@/lib/sources/esri';
import { useLanguage } from '@/components/LanguageProvider';
import styles from './HeroTerrain3D.module.css';

interface OriginPreset {
  plotId: string;
  tagEn: string;
  tagId: string;
  bearing: number;
  pitch: number;
  zoom: number;
}

const ORIGIN_PRESETS: OriginPreset[] = [
  {
    plotId: 'R01',
    tagEn: 'Lampung · R01 (4.89 ha)',
    tagId: 'Lampung · R01 (4,89 ha)',
    bearing: -24,
    pitch: 60,
    zoom: 15.6,
  },
  {
    plotId: 'C-01',
    tagEn: 'Kintamani · Coffee',
    tagId: 'Kintamani · Kopi',
    bearing: 32,
    pitch: 58,
    zoom: 15.5,
  },
  {
    plotId: 'K-01',
    tagEn: 'Luwu · Cocoa',
    tagId: 'Luwu · Kakao',
    bearing: -42,
    pitch: 56,
    zoom: 15.5,
  },
];

export default function HeroTerrain3D({
  plots,
  screensByPlotId,
}: {
  plots: RealPlot[];
  screensByPlotId: Record<string, ScreenResult>;
}) {
  const { lang } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [activeId, setActiveId] = useState<string>('R01');
  const [pitch3d, setPitch3d] = useState<boolean>(true);
  const [mapReady, setMapReady] = useState<boolean>(false);

  const activePlot = useMemo(
    () => plots.find((p) => p.id === activeId) ?? plots[0],
    [plots, activeId]
  );

  const activeScreen = activePlot ? screensByPlotId[activePlot.id] : undefined;
  const activeStyle = activeScreen ? getStatusStyle(activeScreen.status) : getStatusStyle('yellow');

  const featureCollection = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: plots.map((plot) => {
        const sc = screensByPlotId[plot.id];
        const st = sc ? getStatusStyle(sc.status) : getStatusStyle('yellow');
        return {
          type: 'Feature' as const,
          id: plot.id,
          properties: {
            plotId: plot.id,
            name: plot.name,
            colorHex: st.extrusionHex,
            strokeHex: st.colorHex,
            height: Math.max(28, Math.round(plot.areaHa * 12)),
          },
          geometry: plot.geometry as GeoJSON.Geometry,
        };
      }),
    }),
    [plots, screensByPlotId]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let cancelled = false;
    let map: MapLibreMap | null = null;

    async function init() {
      const maplibregl = await import('maplibre-gl');
      if (cancelled || !containerRef.current) return;

      maplibregl.setWorkerUrl('/maplibre-gl-worker.js');

      const initialPlot = plots.find((p) => p.id === 'R01') ?? plots[0];
      const initialCenter = initialPlot
        ? getGeometryCentroid(initialPlot.geometry)
        : ([104.06734, -5.30192] as [number, number]);

      const m = new maplibregl.Map({
        container: containerRef.current,
        style: {
          version: 8,
          sources: {
            esri: {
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
              id: 'esri-imagery',
              type: 'raster',
              source: 'esri',
            },
          ],
          terrain: {
            source: 'terrain-dem',
            exaggeration: 1.45,
          },
        },
        center: initialCenter,
        zoom: 15.6,
        pitch: 60,
        bearing: -24,
        maxPitch: 75,
        attributionControl: false,
        interactive: true,
      });

      map = m;
      m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

      m.on('error', (ev) => {
        const msg = String(ev?.error?.message ?? '');
        if (msg.toLowerCase().includes('terrarium')) {
          try {
            m.setTerrain(null);
          } catch {
            // Ignore
          }
        }
      });

      m.on('load', () => {
        if (cancelled) return;
        m.addSource('hero-plots', {
          type: 'geojson',
          data: featureCollection as GeoJSON.GeoJSON,
        });

        m.addLayer({
          id: 'hero-plots-extrusion',
          type: 'fill-extrusion',
          source: 'hero-plots',
          paint: {
            'fill-extrusion-color': ['get', 'colorHex'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 0.72,
          },
        });

        m.addLayer({
          id: 'hero-plots-outline',
          type: 'line',
          source: 'hero-plots',
          paint: {
            'line-color': '#F7EFE5',
            'line-width': 2.2,
          },
        });

        m.on('click', 'hero-plots-extrusion', (e) => {
          const clickedId = e.features?.[0]?.properties?.plotId;
          if (typeof clickedId === 'string') {
            setActiveId(clickedId);
          }
        });

        setMapReady(true);
      });

      mapRef.current = m;
    }

    init();

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !activePlot) return;
    const preset = ORIGIN_PRESETS.find((p) => p.plotId === activePlot.id);
    const center = getGeometryCentroid(activePlot.geometry);

    map.flyTo({
      center,
      zoom: preset?.zoom ?? 15.5,
      pitch: pitch3d ? (preset?.pitch ?? 58) : 0,
      bearing: pitch3d ? (preset?.bearing ?? -20) : 0,
      duration: 1450,
      essential: true,
    });
  }, [activePlot, pitch3d, mapReady]);

  const centroid = activePlot ? getGeometryCentroid(activePlot.geometry) : [104.06734, -5.30192];

  return (
    <div className={styles.stage}>
      <div className={styles.viewport} ref={containerRef} aria-label="Interactive 3D Satellite Terrain Stage" />

      <div className={styles.topControls}>
        <div className={styles.originTabs} role="tablist" aria-label="Indonesian origin presets">
          {ORIGIN_PRESETS.map((preset) => {
            const p = plots.find((item) => item.id === preset.plotId);
            if (!p) return null;
            const sc = screensByPlotId[p.id];
            const st = sc ? getStatusStyle(sc.status) : getStatusStyle('yellow');
            const selected = activeId === preset.plotId;
            return (
              <button
                key={preset.plotId}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveId(preset.plotId)}
                className={`${styles.originBtn} ${selected ? styles.originBtnActive : ''}`}
              >
                <span className={styles.originDot} style={{ backgroundColor: st.mapHex }} />
                <span>{lang === 'id' ? preset.tagId : preset.tagEn}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={styles.tiltBtn}
          onClick={() => setPitch3d((prev) => !prev)}
        >
          {pitch3d ? '3D Terrain · On' : '2D Top · Flat'}
        </button>
      </div>

      {activePlot && (
        <div className={styles.telemetryCard}>
          <div className={styles.telemetryTop}>
            <span className={styles.telemetryId}>{activePlot.id}</span>
            <span
              className={styles.telemetryBadge}
              style={{
                color: activeStyle.colorHex,
                backgroundColor: activeStyle.bgHex,
                borderColor: activeStyle.borderHex,
              }}
            >
              {activeStyle.symbol} {getStatusLabelByLang(activeScreen?.status ?? 'yellow', lang)}
            </span>
          </div>
          <div className={styles.telemetryTitle}>{activePlot.name}</div>
          <div className={styles.telemetryMeta}>
            <span>{activePlot.region}</span>
            <span>{activePlot.areaHa.toFixed(2)} ha</span>
            <span>{activePlot.crop === 'cocoa' ? (lang === 'id' ? 'Kakao' : 'Cocoa') : (lang === 'id' ? 'Kopi' : 'Coffee')}</span>
          </div>
          <div className={styles.telemetryCoord}>
            GPS: {centroid[1].toFixed(5)}, {centroid[0].toFixed(5)}
          </div>
        </div>
      )}

      <div className={styles.attributionBar}>{ESRI_ATTRIBUTION}</div>
    </div>
  );
}
