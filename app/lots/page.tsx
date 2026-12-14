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
          message:
            errBody?.blockingPlotIds && errBody.blockingPlotIds.length > 0
              ? `The file could not be built. Plot ${errBody.blockingPlotIds.join(', ')} is blocking this shipment.`
              : `${errBody?.error ?? `The file could not be built (HTTP ${res.status}).`}${blockingNames}${failedNames}`,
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
        message: `File ready: ${lotId}-eudr.geojson, ${featureCount} plots. Give this file to your EU buyer to attach to their Due Diligence Statement.`,
      });
    } catch (err) {
      setExportFeedback({
        lotId,
        ok: false,
        message:
          err instanceof Error && err.message
            ? `The file could not be built. ${err.message}`
            : 'The file could not be built. Try again.',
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
        message: 'Enter a weight in kilograms.',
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
            `Not recorded: ${selectedPlotId} has only ${body.remainingKg ?? 0} kg left this season.`,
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
        message: `Recorded ${numericKg} kg for ${selectedPlotId}. ${body.remainingKg ?? 0} kg left this season.`,
      });
    } catch {
      setDeliveryFeedback({
        ok: false,
        message: 'The delivery was not recorded. Try again.',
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
            <p className={styles.eyebrow}>Shipments and volume limits</p>
            <h1 className={styles.title}>Shipments and deliveries</h1>
          </div>
          <span className={styles.metaBadge}>Demo data</span>
        </div>
        <p className={styles.lead}>
          A shipment can leave only when every plot in it is Ready. JejakLahan checks that each
          farm has not delivered more coffee this season than its land can produce, then builds the
          file the EU buyer needs for their Due Diligence Statement (DDS) under the EU
          Deforestation Regulation (EUDR), which applies from 30 December 2026.
        </p>
      </header>

      {loadError ? <div className={styles.feedbackErr}>{loadError}</div> : null}
      {loading ? <p className={styles.lead}>Loading shipments…</p> : null}

      {exportFeedback ? (
        <div className={exportFeedback.ok ? styles.feedbackOk : styles.feedbackErr} role="status">
          <strong>{exportFeedback.lotId}:</strong> {exportFeedback.message}
        </div>
      ) : null}

      <section aria-label="Export lots" className={styles.section}>
        <h2 className={styles.sectionTitle}>Which shipments can leave</h2>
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
                    <span>{isReady ? 'Ready to export' : 'Blocked'}</span>
                  </span>
                </div>

                <div className={styles.countsRow}>
                  {evaluation.plotCount} plots: {evaluation.greenCount} ready,{' '}
                  {evaluation.yellowCount} need a document or a field check, {evaluation.redCount}{' '}
                  blocked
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
                              {bp.plotId} is blocking this shipment
                            </strong>
                            <button
                              type="button"
                              className={styles.simBtn}
                              onClick={() => handleSimulateRemove(evaluation.lot.id, bp.plotId)}
                            >
                              What if {bp.plotId} were removed? (a test, nothing is changed)
                            </button>
                          </div>
                          <p className={styles.blockingReason}>
                            {presentation?.plainGloss ?? bp.reason}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {removed.length > 0 ? (
                  <div className={styles.feedbackOk}>
                    Test result: without {removed.join(', ')} this shipment would read{' '}
                    <strong>{isReady ? 'Ready to export' : 'Blocked'}</strong>. Nothing has changed.{' '}
                    <button
                      type="button"
                      className={styles.simBtn}
                      onClick={() => handleResetSimulation(evaluation.lot.id)}
                    >
                      Undo the test
                    </button>
                  </div>
                ) : null}

                {!isReady && evaluation.blockingPlots.length > 0 ? (
                  <p className={styles.exportBlockedNote} role="status">
                    <strong>Cannot export:</strong> plot{' '}
                    {evaluation.blockingPlots.map((bp) => bp.plotId).join(', ')} is blocked.{' '}
                    {SCREENS_BY_PLOT[evaluation.blockingPlots[0].plotId]
                      ? getStatusPresentation(
                          SCREENS_BY_PLOT[evaluation.blockingPlots[0].plotId]
                        ).plainGloss
                      : evaluation.blockingPlots[0].reason}{' '}
                    (The full technical sentence stays on the plot&rsquo;s own panel.)
                  </p>
                ) : null}

                <div className={styles.actionsRow}>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={!isReady || exportingLotId === evaluation.lot.id}
                    title={
                      !isReady
                        ? `Cannot export: blocked by ${evaluation.blockingPlots
                            .map((bp) => bp.plotId)
                            .join(', ')}`
                        : `Download ${evaluation.lot.id} EU file`
                    }
                    onClick={() => handleExportEuFile(evaluation.lot.id)}
                  >
                    {exportingLotId === evaluation.lot.id
                      ? 'Building the file…'
                      : isReady
                        ? 'Download the EU file'
                        : 'Cannot export yet'}
                  </button>
                  <Link
                    href={`/passport/${encodeURIComponent(evaluation.lot.id)}`}
                    className={styles.secondaryBtn}
                  >
                    Open the shipment passport
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className={styles.section} aria-label="Plot delivery yield caps">
        <div className={styles.yieldHeader}>
          <h2 className={styles.sectionTitle}>Deliveries and volume limits</h2>
          <p className={styles.lead}>
            Each plot has a limit for the season, worked out from its real size at 900 kg/ha
            (assumption, to be confirmed). Enter a delivery below to see the limit enforced. P005
            has only 450 kg left.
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
                  {summary.plotId} ({summary.remainingKg} kg left)
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="delivery-kg" className={styles.label}>
              How many kg?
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
            {submittingDelivery ? 'Checking the limit…' : 'Record this delivery'}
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
                <th className={styles.numCol}>Size (ha)</th>
                <th className={styles.numCol}>Delivered so far (kg)</th>
                <th className={styles.numCol}>Season limit (kg)</th>
                <th className={styles.numCol}>Left this season (kg)</th>
                <th>Share of limit used</th>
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
