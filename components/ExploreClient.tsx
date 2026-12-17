'use client';

import { useMemo, useState } from 'react';
import EvidencePanel, { type ScreenMeta } from '@/components/EvidencePanel';
import { useLanguage } from '@/components/LanguageProvider';
import { MapView } from '@/components/MapView';
import type { CropType, RealPlot } from '@/lib/data/seed';
import {
  getStatusStyle,
  isStatusBlocked,
  isStatusReady,
  isStatusReview,
} from '@/lib/format/status';
import type { Plot, ScreenResult } from '@/lib/rules/types';
import styles from '../app/explore/explore.module.css';

export default function ExploreClient({
  plots,
  initialScreens,
  initialPlotId,
}: {
  plots: RealPlot[];
  initialScreens: Record<string, ScreenResult>;
  initialPlotId?: string;
}) {
  const { lang } = useLanguage();
  const [screensByPlotId, setScreensByPlotId] = useState<Record<string, ScreenResult>>(initialScreens);
  const [screenMetaByPlotId, setScreenMetaByPlotId] = useState<Record<string, ScreenMeta>>({});
  const [cropFilter, setCropFilter] = useState<'all' | CropType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'review' | 'blocked'>('all');
  const [enable3D, setEnable3D] = useState(true);
  const [fitAllVersion, setFitAllVersion] = useState(0);

  const filteredPlots = useMemo(() => {
    return plots.filter((p) => {
      if (cropFilter !== 'all' && p.crop !== cropFilter) return false;
      const sc = screensByPlotId[p.id];
      if (!sc) return statusFilter === 'all';
      if (statusFilter === 'ready') return isStatusReady(sc.status);
      if (statusFilter === 'review') return isStatusReview(sc.status);
      if (statusFilter === 'blocked') return isStatusBlocked(sc.status);
      return true;
    });
  }, [plots, cropFilter, statusFilter, screensByPlotId]);

  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(() => {
    if (initialPlotId && plots.some((p) => p.id === initialPlotId)) return initialPlotId;
    return plots.find((p) => p.id === 'R01')?.id ?? plots[0]?.id ?? null;
  });
  const [zoomToSelected, setZoomToSelected] = useState<boolean>(Boolean(initialPlotId));
  const [zoomVersion, setZoomVersion] = useState(0);

  const selectedRealPlot = useMemo(
    () => plots.find((p) => p.id === selectedPlotId) ?? filteredPlots[0] ?? null,
    [plots, filteredPlots, selectedPlotId]
  );

  const asStandardPlots: Plot[] = useMemo(
    () =>
      filteredPlots.map((p) => ({
        id: p.id,
        name: p.name,
        farmId: p.farmId,
        farmName: p.farmName,
        areaHa: p.areaHa,
        geometry: p.geometry,
        mock: true,
        hasFarmRecord: p.hasFarmRecord,
        yieldCapKg: p.yieldCapKg,
      })),
    [filteredPlots]
  );

  const selectedStandardPlot: Plot | null = selectedRealPlot
    ? {
        id: selectedRealPlot.id,
        name: selectedRealPlot.name,
        farmId: selectedRealPlot.farmId,
        farmName: selectedRealPlot.farmName,
        areaHa: selectedRealPlot.areaHa,
        geometry: selectedRealPlot.geometry,
        mock: true,
        hasFarmRecord: selectedRealPlot.hasFarmRecord,
        yieldCapKg: selectedRealPlot.yieldCapKg,
      }
    : null;

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <div>
          <p className={styles.eyebrow}>PUBLIC 3D SATELLITE EXPLORER · INDONESIA</p>
          <h1 className={styles.title}>
            {lang === 'id'
              ? 'Peta Satelit 3D & Bukti Lahan'
              : 'Public 3D Satellite Proof Explorer'}
          </h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            {lang === 'id'
              ? 'Pilih lahan di bawah untuk memeriksa status EUDR, riwayat tutupan hutan, dan bukti satelitnya.'
              : 'Select any plot chip or polygon to inspect its EUDR screening status and satellite evidence.'}
          </p>
        </div>

        <div className={styles.filtersRow}>
          <select
            aria-label="Filter by crop"
            className={styles.select}
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value as 'all' | CropType)}
          >
            <option value="all">{lang === 'id' ? 'Semua Komoditas' : 'All Crops (Coffee + Cocoa)'}</option>
            <option value="coffee">{lang === 'id' ? 'Kopi (HS 0901)' : 'Coffee (HS 0901)'}</option>
            <option value="cocoa">{lang === 'id' ? 'Kakao (HS 1801)' : 'Cocoa (HS 1801)'}</option>
          </select>

          <select
            aria-label="Filter by screening status"
            className={styles.select}
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'ready' | 'review' | 'blocked')
            }
          >
            <option value="all">{lang === 'id' ? 'Semua Status' : 'All Statuses'}</option>
            <option value="ready">{lang === 'id' ? 'Siap Ekspor' : 'Ready'}</option>
            <option value="review">{lang === 'id' ? 'Perlu Tinjauan' : 'Review Required'}</option>
            <option value="blocked">{lang === 'id' ? 'Diblokir' : 'Blocked'}</option>
          </select>

          <button
            type="button"
            className={`${styles.toggleBtn} ${enable3D ? styles.toggleBtnActive : ''}`}
            onClick={() => setEnable3D((v) => !v)}
          >
            {enable3D ? '3D Terrain: On' : '3D Terrain: Off'}
          </button>

          <button
            type="button"
            className={styles.resetBtn}
            onClick={() => {
              setSelectedPlotId(null);
              setZoomToSelected(false);
              setFitAllVersion((v) => v + 1);
            }}
          >
            All ({filteredPlots.length})
          </button>
        </div>
      </div>

      <div className={styles.chipsStrip}>
        {filteredPlots.map((p) => {
          const sc = screensByPlotId[p.id];
          const st = sc ? getStatusStyle(sc.status) : getStatusStyle('yellow');
          const active = selectedRealPlot?.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedPlotId(p.id);
                setZoomToSelected(true);
                setZoomVersion((v) => v + 1);
              }}
              className={`${styles.plotChip} ${active ? styles.plotChipActive : ''}`}
            >
              <span className={styles.chipDot} style={{ backgroundColor: st.mapHex }} />
              <span>{p.id}</span>
              <span className={styles.chipCrop}>
                {p.crop === 'cocoa' ? 'Cocoa' : 'Coffee'}
                {p.isExample ? ' · Sample' : ''}
              </span>
            </button>
          );
        })}
      </div>

      <div className={styles.splitGrid}>
        <div className={styles.mapCol}>
          <MapView
            plots={asStandardPlots}
            screensByPlotId={screensByPlotId}
            selectedPlotId={selectedPlotId}
            zoomToSelected={zoomToSelected}
            zoomRequestVersion={zoomVersion}
            fitAllVersion={fitAllVersion}
            onSelectPlot={(id) => {
              setSelectedPlotId(id);
              setZoomToSelected(true);
              setZoomVersion((v) => v + 1);
            }}
            drawMode={false}
            draftCorners={[]}
            enable3D={enable3D}
          />
        </div>

        <div className={styles.panelCol}>
          <EvidencePanel
            plot={selectedStandardPlot}
            screen={selectedStandardPlot ? screensByPlotId[selectedStandardPlot.id] ?? null : null}
            screenMeta={
              selectedStandardPlot
                ? screenMetaByPlotId[selectedStandardPlot.id] ?? {
                    mode: 'live',
                    mock: Boolean(selectedRealPlot?.isExample),
                  }
                : undefined
            }
            cropLabel={
              selectedRealPlot
                ? `${selectedRealPlot.crop.toUpperCase()} · ${selectedRealPlot.cooperativeName}${
                    selectedRealPlot.isExample ? ' · Sample plot' : ''
                  }`
                : undefined
            }
            imagery={
              selectedRealPlot?.beforeImageUrl && selectedRealPlot?.afterImageUrl
                ? {
                    beforeUrl: selectedRealPlot.beforeImageUrl,
                    afterUrl: selectedRealPlot.afterImageUrl,
                    beforeDate: selectedRealPlot.beforeDate,
                    afterDate: selectedRealPlot.afterDate,
                  }
                : null
            }
            onScreenUpdated={(id, updated, meta) => {
              setScreensByPlotId((prev) => ({ ...prev, [id]: updated }));
              setScreenMetaByPlotId((prev) => ({ ...prev, [id]: meta }));
            }}
          />
        </div>
      </div>
    </div>
  );
}
