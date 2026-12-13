'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import expectedScreensJson from '@/fixtures/expected-screens.json';
import { getStatusPresentation } from '@/lib/format/status';
import {
  evaluateLot,
  removePlotFromLot,
  type LotEvaluation,
  type PlotDeliverySummary,
} from '@/lib/lots';
import type { Delivery, Lot, ScreenResult } from '@/lib/rules/types';
import styles from './lots.module.css';

interface LotsApiResponse {
  ok: boolean;
  mock: boolean;
  lots: LotEvaluation[];
  deliveries: Delivery[];
  plotSummaries: PlotDeliverySummary[];
  checkedAt: string;
}

interface ExportFeedback {
  lotId: string;
  ok: boolean;
  message: string;
}

interface DeliveryFeedback {
  ok: boolean;
  message: string;
}

const SCREENS_BY_PLOT = expectedScreensJson as Record<string, ScreenResult>;

export default function LotsPage() {
  const [lots, setLots] = useState<Lot[]>([]);
  const [plotSummaries, setPlotSummaries] = useState<PlotDeliverySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [removedByLot, setRemovedByLot] = useState<Record<string, string[]>>({});
  const [exportFeedback, setExportFeedback] = useState<ExportFeedback | null>(null);
  const [exportingLotId, setExportingLotId] = useState<string | null>(null);

  const [selectedPlotId, setSelectedPlotId] = useState<string>('P005');
  const [deliveryKg, setDeliveryKg] = useState<string>('700');
  const [submittingDelivery, setSubmittingDelivery] = useState(false);
  const [deliveryFeedback, setDeliveryFeedback] = useState<DeliveryFeedback | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/lots', { cache: 'no-store' });
        if (!res.ok) {
          throw new Error(`Failed to load lots (HTTP ${res.status})`);
        }
        const data = (await res.json()) as LotsApiResponse;
        if (!active) return;
        setLots(data.lots.map((item) => item.lot));
        setPlotSummaries(data.plotSummaries);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load lots');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const evaluatedLots = useMemo(() => {
    return lots.map((baseLot) => {
      const removed = removedByLot[baseLot.id] ?? [];
      let simulatedLot = baseLot;
      for (const plotId of removed) {
        simulatedLot = removePlotFromLot(simulatedLot, plotId);
      }
      return evaluateLot(simulatedLot, SCREENS_BY_PLOT);
    });
  }, [lots, removedByLot]);

  function handleSimulateRemove(lotId: string, plotId: string) {
    setRemovedByLot((prev) => {
      const existing = prev[lotId] ?? [];
      if (existing.includes(plotId)) return prev;
      return { ...prev, [lotId]: [...existing, plotId] };
    });
  }

  function handleResetSimulation(lotId: string) {
    setRemovedByLot((prev) => {
      const next = { ...prev };
      delete next[lotId];
      return next;
    });
  }

  async function handleExportEuFile(lotId: string) {
    const targetEval = evaluatedLots.find((item) => item.lot.id === lotId);
    if (targetEval && targetEval.status !== 'READY') {
      const blockingSummary = targetEval.blockingPlots
        .map((bp) => `${bp.plotId}: ${bp.reason}`)
        .join('; ');
      setExportFeedback({
        lotId,
        ok: false,
        message: `Export refused: blocked by ${targetEval.blockingPlots
          .map((bp) => bp.plotId)
          .join(', ')}${blockingSummary ? ` (${blockingSummary})` : ''}`,
      });
      return;
    }

    setExportingLotId(lotId);
    setExportFeedback(null);
    try {
      const res = await fetch(`/api/export?lotId=${encodeURIComponent(lotId)}`);
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: string;
          checksFailed?: string[];
          blockingPlotIds?: string[];
        } | null;
        const failedNames =
          errBody?.checksFailed && errBody.checksFailed.length > 0
            ? ` (failed checks: ${errBody.checksFailed.join(', ')})`
            : '';
        const blockingNames =
          errBody?.blockingPlotIds &&
          errBody.blockingPlotIds.length > 0 &&
          !(errBody.error ?? '').includes(errBody.blockingPlotIds[0])
            ? ` (blocking plots: ${errBody.blockingPlotIds.join(', ')})`
            : '';
        setExportFeedback({
          lotId,
          ok: false,
          message: `${errBody?.error ?? `Export failed with HTTP ${res.status}`}${blockingNames}${failedNames}`,
        });
        return;
      }

      const geojsonText = await res.text();
      const parsed = JSON.parse(geojsonText) as {
        features?: Array<{
          properties?: { ProductionPlace?: string; Area?: number };
          geometry?: { type?: string };
        }>;
      };
      const featureCount = parsed.features?.length ?? 0;
      const pointCount =
        parsed.features?.filter((f) => f.geometry?.type === 'Point').length ?? 0;

      const blob = new Blob([geojsonText], { type: 'application/geo+json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${lotId}-eudr.geojson`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setExportFeedback({
        lotId,
        ok: true,
        message: `Exported ${lotId}-eudr.geojson (${featureCount} features; ${pointCount} Point+Area under 4 ha; coordinates rounded to <= 6 decimals). Ready for the EU importer to attach to their DDS.`,
      });
    } catch (err) {
      setExportFeedback({
        lotId,
        ok: false,
        message: err instanceof Error ? err.message : 'Export request failed',
      });
    } finally {
      setExportingLotId(null);
    }
  }

  async function handleDeliverySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numericKg = Number(deliveryKg);
    if (!Number.isFinite(numericKg) || numericKg <= 0) {
      setDeliveryFeedback({
        ok: false,
        message: 'Enter a positive delivery weight in kilograms.',
      });
      return;
    }

    setSubmittingDelivery(true);
    setDeliveryFeedback(null);
    try {
      const res = await fetch('/api/lots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotId: selectedPlotId,
          kg: numericKg,
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        remainingKg?: number;
        error?: string;
        summary?: PlotDeliverySummary;
      };

      if (!res.ok || !body.ok) {
        setDeliveryFeedback({
          ok: false,
          message:
            body.error ??
            `Delivery refused: ${body.remainingKg ?? 0} kg remaining under yield cap.`,
        });
        return;
      }

      if (body.summary) {
        setPlotSummaries((prev) =>
          prev.map((item) => (item.plotId === body.summary!.plotId ? body.summary! : item))
        );
      }

      setDeliveryFeedback({
        ok: true,
        message: `Recorded ${numericKg} kg delivery for ${selectedPlotId}. ${body.remainingKg ?? 0} kg remaining under yield cap.`,
      });
    } catch (err) {
      setDeliveryFeedback({
        ok: false,
        message: err instanceof Error ? err.message : 'Delivery submission failed',
      });
    } finally {
      setSubmittingDelivery(false);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerTop}>
          <div>
            <p className={styles.eyebrow}>Export Readiness &amp; Yield Caps</p>
            <h1 className={styles.title}>Export Lots &amp; Deliveries</h1>
          </div>
          <span className={styles.metaBadge}>demo data</span>
        </div>
        <p className={styles.lead}>
          A lot is READY only when every plot in the lot is screened green. JejakLahan validates
          seasonal delivery yield caps and builds EU-shaped GeoJSON exports; the EU importer files
          the Due Diligence Statement (DDS).
        </p>
      </header>

      {loadError ? <div className={styles.feedbackErr}>{loadError}</div> : null}
      {loading ? <p className={styles.lead}>Loading lots and delivery caps…</p> : null}

      {exportFeedback ? (
        <div className={exportFeedback.ok ? styles.feedbackOk : styles.feedbackErr} role="status">
          <strong>{exportFeedback.lotId}:</strong> {exportFeedback.message}
        </div>
      ) : null}

      <section aria-label="Export lots" className={styles.section}>
        <h2 className={styles.sectionTitle}>Lot readiness</h2>
        <div className={styles.lotsGrid}>
          {evaluatedLots.map((evaluation) => {
            const removed = removedByLot[evaluation.lot.id] ?? [];
            const isReady = evaluation.status === 'READY';

            return (
              <article key={evaluation.lot.id} className={styles.lotCard}>
                <div className={styles.lotHeader}>
                  <div>
                    <h3 className={styles.lotId}>{evaluation.lot.id}</h3>
                    <p className={styles.lotName}>{evaluation.lot.name}</p>
                  </div>
                  <span className={isReady ? styles.badgeReady : styles.badgeBlocked}>
                    <span aria-hidden="true">{isReady ? '✓' : '×'}</span>
                    <span>{evaluation.status}</span>
                  </span>
                </div>

                <div className={styles.countsRow}>
                  {evaluation.plotCount} plots ({evaluation.greenCount} screened,{' '}
                  {evaluation.yellowCount} review required, {evaluation.redCount} blocked)
                </div>

                <div className={styles.plotChips}>
                  {evaluation.lot.plotIds.map((pid) => (
                    <Link
                      key={pid}
                      href={`/map?plot=${encodeURIComponent(pid)}`}
                      className={styles.plotChip}
                    >
                      {pid}
                    </Link>
                  ))}
                </div>

                {evaluation.blockingPlots.length > 0 ? (
                  <div className={styles.blockingBox}>
                    {evaluation.blockingPlots.map((bp) => {
                      const screen = SCREENS_BY_PLOT[bp.plotId];
                      const presentation = screen ? getStatusPresentation(screen) : null;
                      return (
                        <div
                          key={bp.plotId}
                          className={styles.blockingRow}
                          style={
                            presentation
                              ? {
                                  color: presentation.colorHex,
                                  backgroundColor: presentation.bgHex,
                                  borderLeftColor: presentation.colorHex,
                                }
                              : undefined
                          }
                        >
                          <div className={styles.blockingHeader}>
                            <strong className={styles.mono}>
                              Blocking plot: {bp.plotId} ({presentation?.badgeLabel ?? 'Blocked'})
                            </strong>
                            <button
                              type="button"
                              className={styles.simBtn}
                              onClick={() => handleSimulateRemove(evaluation.lot.id, bp.plotId)}
                            >
                              Simulate removing {bp.plotId}
                            </button>
                          </div>
                          <p className={styles.blockingReason}>{bp.reason}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {removed.length > 0 ? (
                  <div className={styles.feedbackOk}>
                    Simulated removal of {removed.join(', ')} &mdash; lot recalculated as{' '}
                    <strong>{evaluation.status}</strong>.{' '}
                    <button
                      type="button"
                      className={styles.simBtn}
                      onClick={() => handleResetSimulation(evaluation.lot.id)}
                    >
                      Reset
                    </button>
                  </div>
                ) : null}

                {!isReady && evaluation.blockingPlots.length > 0 ? (
                  <p className={styles.exportBlockedNote} role="status">
                    <strong>Export disabled:</strong> blocked by{' '}
                    {evaluation.blockingPlots.map((bp) => bp.plotId).join(', ')} &mdash;{' '}
                    {evaluation.blockingPlots[0].reason}
                  </p>
                ) : null}

                <div className={styles.actionsRow}>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={!isReady || exportingLotId === evaluation.lot.id}
                    title={
                      !isReady
                        ? `Export disabled: blocked by ${evaluation.blockingPlots
                            .map((bp) => bp.plotId)
                            .join(', ')}`
                        : `Export ${evaluation.lot.id} EU GeoJSON`
                    }
                    onClick={() => handleExportEuFile(evaluation.lot.id)}
                  >
                    {exportingLotId === evaluation.lot.id
                      ? 'Exporting…'
                      : isReady
                        ? 'Export EU file'
                        : 'Export disabled (blocked)'}
                  </button>
                  <Link
                    href={`/passport/${encodeURIComponent(evaluation.lot.id)}`}
                    className={styles.secondaryBtn}
                  >
                    Open Passport
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className={styles.section} aria-label="Plot delivery yield caps">
        <div className={styles.yieldHeader}>
          <h2 className={styles.sectionTitle}>Deliveries &amp; yield-cap check</h2>
          <p className={styles.lead}>
            Each plot&rsquo;s seasonal yield cap is computed from its equal-area hectares (900
            kg/ha). Submit a delivery below to test live yield-cap enforcement (e.g. 700 kg on
            P005 where 450 kg remains).
          </p>
        </div>

        <form className={styles.deliveryForm} onSubmit={handleDeliverySubmit}>
          <div className={styles.field}>
            <label htmlFor="delivery-plot" className={styles.label}>
              Plot
            </label>
            <select
              id="delivery-plot"
              className={styles.select}
              value={selectedPlotId}
              onChange={(e) => setSelectedPlotId(e.target.value)}
            >
              {plotSummaries.map((summary) => (
                <option key={summary.plotId} value={summary.plotId}>
                  {summary.plotId} ({summary.remainingKg} kg remaining)
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="delivery-kg" className={styles.label}>
              Delivery weight (kg)
            </label>
            <input
              id="delivery-kg"
              type="number"
              min="1"
              step="1"
              className={styles.input}
              value={deliveryKg}
              onChange={(e) => setDeliveryKg(e.target.value)}
            />
          </div>

          <button type="submit" className={styles.primaryBtn} disabled={submittingDelivery}>
            {submittingDelivery ? 'Checking cap…' : 'Record delivery'}
          </button>
        </form>

        {deliveryFeedback ? (
          <div
            className={deliveryFeedback.ok ? styles.feedbackOk : styles.feedbackErr}
            role="status"
          >
            {deliveryFeedback.message}
          </div>
        ) : null}

        <div
          tabIndex={0}
          role="region"
          aria-label="Plot delivery yield caps table"
          className={styles.tableWrap}
        >
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Plot</th>
                <th className={styles.numCol}>Area (ha)</th>
                <th className={styles.numCol}>Delivered (kg)</th>
                <th className={styles.numCol}>Yield cap (kg)</th>
                <th className={styles.numCol}>Remaining (kg)</th>
                <th>Cap utilization</th>
              </tr>
            </thead>
            <tbody>
              {plotSummaries.map((summary) => {
                const isNearCap = summary.utilizationPct >= 80;
                return (
                  <tr key={summary.plotId} className={isNearCap ? styles.highlightRow : undefined}>
                    <th scope="row" className={styles.plotRowHead}>
                      <strong className={styles.mono}>{summary.plotId}</strong>{' '}
                      <span className={styles.plotRowName}>&mdash; {summary.plotName}</span>
                    </th>
                    <td data-label="Area" className={styles.numCell}>
                      {summary.areaHa.toFixed(2)}
                    </td>
                    <td data-label="Delivered" className={styles.numCell}>
                      {summary.deliveredKg} kg
                    </td>
                    <td data-label="Yield cap" className={styles.numCell}>
                      {summary.capKg} kg
                    </td>
                    <td data-label="Remaining" className={styles.numCell}>
                      <strong>{summary.remainingKg} kg</strong>
                    </td>
                    <td data-label="Utilization">
                      <div className={styles.utilCell}>
                        <div
                          className={styles.capBarTrack}
                          aria-label={`${summary.utilizationPct}%`}
                        >
                          <div
                            className={isNearCap ? styles.capBarFillWarn : styles.capBarFill}
                            style={{ width: `${Math.min(100, summary.utilizationPct)}%` }}
                          />
                        </div>
                        <span className={styles.mono}>{summary.utilizationPct}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
