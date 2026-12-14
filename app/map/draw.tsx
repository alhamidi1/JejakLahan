'use client';

import { useMemo, useState } from 'react';
import EvidencePanel, { type ScreenMeta } from '@/components/EvidencePanel';
import MapView from '@/components/MapView';
import { getStatusPresentation } from '@/lib/format/status';
import { computePolygonAreaHa, roundCoord } from '@/lib/geo/area';
import type { GeoJsonPolygon, Plot, RuleHit, ScreenResult } from '@/lib/rules/types';
import mapStyles from './map.module.css';
import styles from './draw.module.css';

export interface DrawPlotControlsProps {
  corners: Array<[number, number]>;
  onSetFirstCorner: (coord: [number, number]) => void;
  onUndoCorner: () => void;
  onClearCorners: () => void;
  onPlotScreened: (plot: Plot, screen: ScreenResult, meta: ScreenMeta) => void;
  onCancel: () => void;
}

export function DrawPlotControls({
  corners,
  onSetFirstCorner,
  onUndoCorner,
  onClearCorners,
  onPlotScreened,
  onCancel,
}: DrawPlotControlsProps) {
  const [plotName, setPlotName] = useState('New plot (demo data)');
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const liveAreaHa = useMemo(() => computePolygonAreaHa(corners), [corners]);
  const canSave = corners.length >= 3 && liveAreaHa > 0 && !saving;

  function handleUseMyLocation() {
    setSaveError(null);

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setLocationNotice('Location is off — tap the map to add corners');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coord: [number, number] = [
          roundCoord(position.coords.longitude, 6),
          roundCoord(position.coords.latitude, 6),
        ];
        onSetFirstCorner(coord);
        setLocationNotice(
          `First corner placed at ${coord[1].toFixed(5)}, ${coord[0].toFixed(5)}. Tap the map for corners 2 and 3.`
        );
        setLocating(false);
      },
      () => {
        setLocationNotice('Location is off — tap the map to add corners');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  }

  async function handleSaveAndScreen() {
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);

    const closedRing = [...corners, corners[0]].map(
      ([lon, lat]) => [roundCoord(lon, 6), roundCoord(lat, 6)] as [number, number]
    );
    const geometry: GeoJsonPolygon = {
      type: 'Polygon',
      coordinates: [closedRing],
    };
    const areaHa = Number(computePolygonAreaHa(closedRing).toFixed(4));
    const generatedId = `P-DRAW-${String(Date.now()).slice(-4)}`;
    const trimmedName = plotName.trim() || `Drawn Plot ${generatedId}`;

    try {
      const response = await fetch('/api/screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotId: generatedId,
          plotName: trimmedName,
          geometry,
          areaHa,
          hasFarmRecord: false,
        }),
      });

      const payload = (await response.json()) as {
        plotId?: string;
        status?: ScreenResult['status'];
        hits?: RuleHit[];
        checkedAt?: string;
        mode?: 'live' | 'cached';
        cached?: boolean;
        mock?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.status || !Array.isArray(payload.hits) || !payload.checkedAt) {
        setSaveError(payload.error || 'Could not check the new plot.');
        return;
      }

      const resolvedId = payload.plotId || generatedId;
      const newPlot: Plot = {
        id: resolvedId,
        name: trimmedName,
        farmId: 'F-FIELD',
        farmName: 'New plot (demo data)',
        areaHa,
        geometry,
        mock: true,
        hasFarmRecord: false,
      };

      const newScreen: ScreenResult = {
        plotId: resolvedId,
        status: payload.status,
        hits: payload.hits,
        checkedAt: payload.checkedAt,
      };

      onPlotScreened(newPlot, newScreen, {
        mode: payload.mode,
        cached: payload.cached,
        mock: payload.mock,
      });
    } catch {
      setSaveError('Could not reach the server. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.drawPanel} aria-label="Draw a plot controls">
      <div className={styles.panelBody}>
        <div className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Draw the plot boundary</span>
            <h2 className={styles.title}>Draw a plot on the map</h2>
          </div>
          <button type="button" className={styles.ghostButton} onClick={onCancel}>
            Cancel
          </button>
        </div>

        <p className={styles.instructions}>
          Place at least 3 corners using GPS for your first corner or tapping directly on the
          satellite imagery.
        </p>

        <label className={styles.inputLabel}>
          <span>Plot label</span>
          <input
            type="text"
            value={plotName}
            onChange={(e) => setPlotName(e.target.value)}
            className={styles.textInput}
            maxLength={80}
          />
        </label>

        <div className={styles.gpsRow}>
          <button
            type="button"
            className={styles.gpsButton}
            onClick={handleUseMyLocation}
            disabled={locating}
          >
            {locating ? 'Locating…' : 'Use my location'}
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onUndoCorner}
            disabled={corners.length === 0}
          >
            Undo last corner
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onClearCorners}
            disabled={corners.length === 0}
          >
            Start over
          </button>
        </div>

        {locationNotice && (
          <div className={styles.noticeBox} role="status">
            {locationNotice}
          </div>
        )}

        <div className={styles.metricsStrip}>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Corners added</span>
            <span className={styles.metricValue}>
              {corners.length} {corners.length < 3 ? '(need 3+)' : 'ready'}
            </span>
          </div>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Estimated size</span>
            <span className={styles.metricValue}>{liveAreaHa.toFixed(4)} ha</span>
          </div>
        </div>

        <p className={styles.projectionNote}>
          Projected in equal-area meters on WGS84 authalic radius (never raw degrees).
        </p>

        {corners.length > 0 && (
          <details className={styles.disclosure}>
            <summary className={styles.disclosureSummary}>
              Corner coordinates ({corners.length})
            </summary>
            <ol className={styles.cornerList}>
              {corners.map(([lon, lat], idx) => (
                <li key={`${idx}-${lon}-${lat}`}>
                  Corner {idx + 1}: {lat.toFixed(6)}, {lon.toFixed(6)}
                </li>
              ))}
            </ol>
          </details>
        )}

        {saveError && <p className={styles.errorText}>{saveError}</p>}
      </div>

      <div className={styles.stickyFooter}>
        <button
          type="button"
          className={styles.saveButton}
          onClick={handleSaveAndScreen}
          disabled={!canSave}
        >
          {saving ? 'Checking the plot…' : 'Save and check the plot'}
        </button>
      </div>
    </section>
  );
}

export interface MapWorkspaceProps {
  initialPlots: Plot[];
  initialScreens: Record<string, ScreenResult>;
  initialSelectedPlotId: string | null;
  initialZoomToSelected?: boolean;
}

export function MapWorkspace({
  initialPlots,
  initialScreens,
  initialSelectedPlotId,
  initialZoomToSelected = false,
}: MapWorkspaceProps) {
  const [plots, setPlots] = useState<Plot[]>(initialPlots);
  const [screensByPlotId, setScreensByPlotId] =
    useState<Record<string, ScreenResult>>(initialScreens);
  const [screenMetaByPlotId, setScreenMetaByPlotId] = useState<Record<string, ScreenMeta>>({});
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(initialSelectedPlotId);
  const [shouldZoomSelected, setShouldZoomSelected] = useState<boolean>(initialZoomToSelected);
  const [zoomRequestVersion, setZoomRequestVersion] = useState<number>(0);
  const [drawMode, setDrawMode] = useState(false);
  const [draftCorners, setDraftCorners] = useState<Array<[number, number]>>([]);
  const [fitAllVersion, setFitAllVersion] = useState(0);

  const selectedPlot = useMemo(
    () => plots.find((p) => p.id === selectedPlotId) ?? null,
    [plots, selectedPlotId]
  );
  const selectedScreen = selectedPlot ? screensByPlotId[selectedPlot.id] ?? null : null;

  function handleSelectPlot(plotId: string) {
    setDrawMode(false);
    setSelectedPlotId(plotId);
    setShouldZoomSelected(true);
    setZoomRequestVersion((v) => v + 1);
  }

  function handleAddCorner(coord: [number, number]) {
    setDraftCorners((prev) => [...prev, coord]);
  }

  function handleSetFirstCorner(coord: [number, number]) {
    setDraftCorners((prev) => (prev.length === 0 ? [coord] : [coord, ...prev.slice(1)]));
  }

  function handleScreenUpdated(plotId: string, updated: ScreenResult, meta: ScreenMeta) {
    setScreensByPlotId((prev) => ({ ...prev, [plotId]: updated }));
    setScreenMetaByPlotId((prev) => ({ ...prev, [plotId]: meta }));
  }

  function handleRestoreCached(plotId: string) {
    const cachedScreen = initialScreens[plotId];
    if (!cachedScreen) return;
    setScreensByPlotId((prev) => ({ ...prev, [plotId]: cachedScreen }));
    setScreenMetaByPlotId((prev) => {
      const next = { ...prev };
      delete next[plotId];
      return next;
    });
  }

  function handlePlotScreened(newPlot: Plot, newScreen: ScreenResult, meta: ScreenMeta) {
    setPlots((prev) => [...prev, newPlot]);
    setScreensByPlotId((prev) => ({ ...prev, [newPlot.id]: newScreen }));
    setScreenMetaByPlotId((prev) => ({ ...prev, [newPlot.id]: meta }));
    setDraftCorners([]);
    setDrawMode(false);
    setSelectedPlotId(newPlot.id);
    setShouldZoomSelected(true);
    setZoomRequestVersion((v) => v + 1);
  }

  function handleToggleDrawMode() {
    setDrawMode((prev) => {
      const next = !prev;
      if (next) {
        setDraftCorners([]);
      }
      return next;
    });
  }

  return (
    <div className={mapStyles.pageShell}>
      <p className={mapStyles.introBanner}>
        JejakLahan checks coffee plots against the EU Deforestation Regulation (EUDR), which
        applies from 30 December 2026. It is for cooperatives and exporters selling to the EU. Pick
        a plot to see its result.
      </p>

      <div className={mapStyles.workspace}>
        <div className={mapStyles.mapColumn}>
          <div className={mapStyles.floatingBar}>
            <div
              className={mapStyles.plotScroller}
              role="region"
              aria-label="Plot selector"
              tabIndex={0}
            >
              <button
                type="button"
                className={
                  !drawMode && selectedPlotId === null
                    ? mapStyles.plotChipActive
                    : mapStyles.plotChip
                }
                aria-pressed={!drawMode && selectedPlotId === null}
                onClick={() => {
                  setDrawMode(false);
                  setSelectedPlotId(null);
                  setShouldZoomSelected(false);
                  setFitAllVersion((v) => v + 1);
                }}
              >
                All {plots.length} plots
              </button>

              {plots.map((plot) => {
                const screen = screensByPlotId[plot.id];
                const presentation = screen ? getStatusPresentation(screen) : null;
                const isSelected = !drawMode && selectedPlotId === plot.id;
                const chipStyle =
                  isSelected && presentation
                    ? {
                        backgroundColor: presentation.bgHex,
                        borderColor: presentation.mapHex,
                        color: presentation.colorHex,
                        boxShadow: `inset 0 0 0 1px ${presentation.mapHex}`,
                      }
                    : presentation
                      ? {
                          borderColor: presentation.borderHex,
                        }
                      : undefined;
                return (
                  <button
                    key={plot.id}
                    type="button"
                    className={isSelected ? mapStyles.plotChipActive : mapStyles.plotChip}
                    style={chipStyle}
                    aria-pressed={isSelected}
                    data-plot-id={plot.id}
                    data-status-label={presentation?.displayLabel ?? 'Not checked yet'}
                    title={
                      presentation
                        ? `${plot.id}: ${presentation.displayLabel}`
                        : `${plot.id}: Not checked yet`
                    }
                    onClick={() => handleSelectPlot(plot.id)}
                  >
                    {presentation && (
                      <span
                        className={mapStyles.statusDot}
                        style={{ backgroundColor: presentation.mapHex }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{plot.id}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={drawMode ? mapStyles.activeDrawToggle : mapStyles.drawToggle}
              onClick={handleToggleDrawMode}
            >
              {drawMode ? 'Finish drawing' : 'Draw a new plot'}
            </button>
          </div>

          <MapView
            plots={plots}
            screensByPlotId={screensByPlotId}
            selectedPlotId={selectedPlotId}
            zoomToSelected={shouldZoomSelected}
            zoomRequestVersion={zoomRequestVersion}
            onSelectPlot={handleSelectPlot}
            drawMode={drawMode}
            draftCorners={draftCorners}
            onAddCorner={handleAddCorner}
            fitAllVersion={fitAllVersion}
          />
        </div>

        <aside className={mapStyles.panelColumn} aria-label="Plot evidence inspector">
          {drawMode ? (
            <DrawPlotControls
              corners={draftCorners}
              onSetFirstCorner={handleSetFirstCorner}
              onUndoCorner={() => setDraftCorners((prev) => prev.slice(0, -1))}
              onClearCorners={() => setDraftCorners([])}
              onPlotScreened={handlePlotScreened}
              onCancel={() => {
                setDrawMode(false);
                setDraftCorners([]);
              }}
            />
          ) : (
            <EvidencePanel
              plot={selectedPlot}
              screen={selectedScreen}
              screenMeta={selectedPlot ? screenMetaByPlotId[selectedPlot.id] : undefined}
              onScreenUpdated={handleScreenUpdated}
              onRestoreCached={
                selectedPlot && initialScreens[selectedPlot.id] ? handleRestoreCached : undefined
              }
            />
          )}
        </aside>
      </div>
    </div>
  );
}

export default DrawPlotControls;
