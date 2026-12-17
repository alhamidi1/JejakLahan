'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/components/LanguageProvider';
import expectedScreensJson from '@/fixtures/expected-screens.json';
import { getStatusPresentation } from '@/lib/format/status';
import {
  evaluateLot,
  removePlotFromLot,
  type LotEvaluation,
  type PlotDeliverySummary,
} from '@/lib/lots';
import type { Delivery, Lot, ScreenResult } from '@/lib/rules/types';
import styles from '../app/lots/lots.module.css';

interface LotMetaEntry {
  crop: 'coffee' | 'cocoa';
  hsCode: string;
  cooperativeName: string;
  exporterName: string;
  shariaAkad: string;
  isExample?: boolean;
}

interface LotsApiResponse {
  ok: boolean;
  mock: boolean;
  lots: LotEvaluation[];
  deliveries: Delivery[];
  plotSummaries: PlotDeliverySummary[];
  screensByPlotId?: Record<string, ScreenResult>;
  lotMetaById?: Record<string, LotMetaEntry>;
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

const FALLBACK_SCREENS = expectedScreensJson as Record<string, ScreenResult>;

export default function LotsClient() {
  const { lang } = useLanguage();
  const isId = lang === 'id';
  const [lots, setLots] = useState<Lot[]>([]);
  const [plotSummaries, setPlotSummaries] = useState<PlotDeliverySummary[]>([]);
  const [screensByPlot, setScreensByPlot] = useState<Record<string, ScreenResult>>(FALLBACK_SCREENS);
  const [lotMetaById, setLotMetaById] = useState<Record<string, LotMetaEntry>>({});
  const [cropFilter, setCropFilter] = useState<'all' | 'coffee' | 'cocoa'>('all');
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
        if (data.screensByPlotId) {
          setScreensByPlot(data.screensByPlotId);
        }
        if (data.lotMetaById) {
          setLotMetaById(data.lotMetaById);
        }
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
    return lots
      .filter((lot) => {
        if (cropFilter === 'all') return true;
        const meta = lotMetaById[lot.id];
        return meta ? meta.crop === cropFilter : cropFilter === 'coffee';
      })
      .map((baseLot) => {
        const removed = removedByLot[baseLot.id] ?? [];
        let simulatedLot = baseLot;
        for (const plotId of removed) {
          simulatedLot = removePlotFromLot(simulatedLot, plotId);
        }
        return evaluateLot(simulatedLot, screensByPlot);
      });
  }, [lots, cropFilter, lotMetaById, removedByLot, screensByPlot]);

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
        setExportFeedback({
          lotId,
          ok: false,
          message:
            errBody?.blockingPlotIds && errBody.blockingPlotIds.length > 0
              ? `The file could not be built. Plot ${errBody.blockingPlotIds.join(', ')} is blocking this shipment.`
              : errBody?.error ?? `The file could not be built (HTTP ${res.status}).`,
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

      const blob = new Blob([geojsonText], { type: 'application/geo+json;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${lotId}.geojson`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);

      setExportFeedback({
        lotId,
        ok: true,
        message: `Downloaded ${lotId}.geojson (${featureCount} EU GeoJSON features; Point for <=4 ha, Polygon for >4 ha).`,
      });
    } catch {
      setExportFeedback({
        lotId,
        ok: false,
        message: 'Could not reach export endpoint.',
      });
    } finally {
      setExportingLotId(null);
    }
  }

  async function handleDeliverySubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const kg = Number(deliveryKg);
    if (!Number.isFinite(kg) || kg <= 0) {
      setDeliveryFeedback({ ok: false, message: 'Enter a positive kg weight.' });
      return;
    }

    setSubmittingDelivery(true);
    setDeliveryFeedback(null);
    try {
      const res = await fetch('/api/lots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plotId: selectedPlotId, kg }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        remainingKg?: number;
      };
      if (!res.ok || !json.ok) {
        setDeliveryFeedback({
          ok: false,
          message: json.error ?? 'Delivery exceeded plot yield cap.',
        });
        return;
      }
      setDeliveryFeedback({
        ok: true,
        message: `Accepted ${kg} kg for ${selectedPlotId}. Remaining cap: ${json.remainingKg} kg.`,
      });
    } catch {
      setDeliveryFeedback({
        ok: false,
        message: 'The delivery check failed.',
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
            <p className={styles.eyebrow}>
              {isId ? 'LOT EKSPOR KOPI (HS 0901) & KAKAO (HS 1801)' : 'COFFEE (HS 0901) & COCOA (HS 1801) EXPORT LOTS'}
            </p>
            <h1 className={styles.title}>
              {isId ? 'Pengiriman, Ekspor GeoJSON & Pak Uji Tuntas' : 'Shipments, GeoJSON Export & Evidence Packs'}
            </h1>
          </div>

          <div
            className={styles.cropTabs}
            role="group"
            aria-label={isId ? 'Filter lot berdasarkan komoditas' : 'Filter lots by commodity'}
          >
            <button
              type="button"
              onClick={() => setCropFilter('all')}
              className={`${styles.filterBtn} ${cropFilter === 'all' ? styles.filterBtnActive : ''}`}
            >
              {isId ? 'Semua Lot' : 'All Lots'}
            </button>
            <button
              type="button"
              onClick={() => setCropFilter('coffee')}
              className={`${styles.filterBtn} ${cropFilter === 'coffee' ? styles.filterBtnActive : ''}`}
            >
              {isId ? 'Kopi (HS 0901)' : 'Coffee (HS 0901)'}
            </button>
            <button
              type="button"
              onClick={() => setCropFilter('cocoa')}
              className={`${styles.filterBtn} ${cropFilter === 'cocoa' ? styles.filterBtnActive : ''}`}
            >
              {isId ? 'Kakao (HS 1801)' : 'Cocoa (HS 1801)'}
            </button>
          </div>
        </div>
        <p className={styles.lead}>
          {isId
            ? 'Pengiriman hanya dapat dilakukan jika setiap lahan tertaut berstatus Siap. Setiap lot memeriksa batas volume musiman 900 kg/ha, menerapkan Akad Syariah transparan (Rp 0 biaya petani), serta mengekspor berkas GeoJSON UE dan Pak Uji Tuntas cetak sesuai EUDR (30 Desember 2026).'
            : 'A shipment can leave only when every linked plot is Ready. Each lot checks the 900 kg/ha season volume limit (assumption, to be confirmed), enforces transparent Sharia Akad terms (Rp 0 farmer fee), and exports EU-shaped GeoJSON plus a printable Due Diligence Evidence Pack under the EU Deforestation Regulation (EUDR, 30 December 2026).'}
        </p>
      </header>

      {loadError ? <div className={styles.feedbackErr}>{loadError}</div> : null}
      {loading ? <p className={styles.lead}>{isId ? 'Memuat daftar lot…' : 'Loading shipments…'}</p> : null}

      {exportFeedback ? (
        <div className={exportFeedback.ok ? styles.feedbackOk : styles.feedbackErr} role="status">
          <strong>{exportFeedback.lotId}:</strong> {exportFeedback.message}
        </div>
      ) : null}

      <section aria-label="Export lots" className={styles.section}>
        <div className={styles.lotsGrid}>
          {evaluatedLots.map((evaluation) => {
            const removed = removedByLot[evaluation.lot.id] ?? [];
            const isReady = evaluation.status === 'READY';
            const meta = lotMetaById[evaluation.lot.id];

            return (
              <article key={evaluation.lot.id} className={styles.lotCard}>
                <div className={styles.lotHeader}>
                  <div>
                    <div className={styles.lotTagRow}>
                      <h2 className={styles.lotId}>{evaluation.lot.id}</h2>
                      {meta && (
                        <span className={styles.hsTag}>
                          {meta.crop === 'cocoa' ? (isId ? 'Kakao' : 'Cocoa') : isId ? 'Kopi' : 'Coffee'} &middot; HS{' '}
                          {meta.hsCode}
                        </span>
                      )}
                      {meta?.isExample && (
                        <span className={styles.exampleTag}>{isId ? 'Data contoh' : 'Sample data'}</span>
                      )}
                    </div>
                    <p className={styles.lotName}>{evaluation.lot.name}</p>
                    <p className={styles.lotBuyer}>{evaluation.lot.buyerLabel}</p>
                  </div>
                  <span className={isReady ? styles.badgeReady : styles.badgeBlocked}>
                    <span aria-hidden="true">{isReady ? '✓' : '×'}</span>
                    <span>
                      {isReady ? (isId ? 'Siap ekspor' : 'Ready to export') : isId ? 'Diblokir' : 'Blocked'}
                    </span>
                  </span>
                </div>

                <div className={styles.shariaBar}>
                  <span>{meta?.shariaAkad ?? 'Akad Wakalah & Ijarah — Rp 0 Farmer Fee'}</span>
                </div>

                <div className={styles.countsRow}>
                  {isId
                    ? `${evaluation.plotCount} lahan: ${evaluation.greenCount} siap, ${evaluation.yellowCount} ditinjau, ${evaluation.redCount} diblokir`
                    : `${evaluation.plotCount} plots: ${evaluation.greenCount} ready, ${evaluation.yellowCount} review, ${evaluation.redCount} blocked`}
                </div>

                <div className={styles.plotChips}>
                  {evaluation.lot.plotIds.map((pid) => (
                    <Link
                      key={pid}
                      href={`/explore?plot=${encodeURIComponent(pid)}`}
                      className={styles.plotChip}
                    >
                      {pid}
                    </Link>
                  ))}
                </div>

                {evaluation.blockingPlots.length > 0 ? (
                  <div className={styles.blockingBox}>
                    {evaluation.blockingPlots.map((bp) => {
                      const screen = screensByPlot[bp.plotId];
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
                              {isId
                                ? `${bp.plotId} memblokir pengiriman ini`
                                : `${bp.plotId} is blocking this shipment`}
                            </strong>
                            <button
                              type="button"
                              className={styles.simBtn}
                              onClick={() => handleSimulateRemove(evaluation.lot.id, bp.plotId)}
                            >
                              {isId
                                ? `Demo: keluarkan ${bp.plotId} untuk pratinjau ekspor`
                                : `Demo: remove ${bp.plotId} to preview an export`}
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
                    {isId ? `Pratinjau: mengeluarkan ${removed.join(', ')} membuat lot ini ` : `Test preview: removing ${removed.join(', ')} makes this lot `}
                    <strong>
                      {isReady ? (isId ? 'Siap ekspor' : 'Ready to export') : isId ? 'Diblokir' : 'Blocked'}
                    </strong>{' '}
                    ({isId ? 'data asli tidak berubah' : 'real data unchanged'}).{' '}
                    <button
                      type="button"
                      className={styles.simBtn}
                      onClick={() => handleResetSimulation(evaluation.lot.id)}
                    >
                      {isId ? 'Batalkan pratinjau' : 'Undo preview'}
                    </button>
                  </div>
                ) : null}

                <div className={styles.actionsRow}>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={!isReady || exportingLotId === evaluation.lot.id}
                    onClick={() => handleExportEuFile(evaluation.lot.id)}
                  >
                    {exportingLotId === evaluation.lot.id
                      ? isId
                        ? 'Membuat GeoJSON UE…'
                        : 'Building EU GeoJSON…'
                      : isReady
                        ? isId
                          ? 'Unduh GeoJSON UE'
                          : 'Download EU GeoJSON'
                        : isId
                          ? 'Diblokir — Tidak Dapat Ekspor'
                          : 'Blocked — Cannot Export'}
                  </button>
                  <Link
                    href={`/lots/${encodeURIComponent(evaluation.lot.id)}/print`}
                    className={styles.secondaryBtn}
                  >
                    {isId ? 'Cetak Pak Bukti' : 'Print Evidence Pack'}
                  </Link>
                  <Link
                    href={`/passport/${encodeURIComponent(evaluation.lot.id)}`}
                    className={styles.secondaryBtn}
                  >
                    {isId ? 'Paspor QR →' : 'QR Passport →'}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className={styles.section} aria-label="Plot delivery yield caps">
        <div className={styles.yieldHeader}>
          <h2 className={styles.sectionTitle}>
            {isId ? 'Penegakan Batas Panen (900 kg/ha)' : 'Yield-Cap Enforcement (900 kg/ha)'}
          </h2>
          <p className={styles.lead}>
            {isId
              ? 'Setiap lahan melacak berat panen tahunan terhadap batas luas terproyeksi (900 kg/ha).'
              : 'Each plot tracks annual delivered weight against its projected area cap (900 kg/ha, assumption to be confirmed).'}
          </p>
        </div>

        <form className={styles.deliveryForm} onSubmit={handleDeliverySubmit}>
          <div className={styles.field}>
            <label htmlFor="delivery-plot" className={styles.label}>
              {isId ? 'Lahan' : 'Plot'}
            </label>
            <select
              id="delivery-plot"
              className={styles.select}
              value={selectedPlotId}
              onChange={(e) => setSelectedPlotId(e.target.value)}
            >
              {plotSummaries.map((summary) => (
                <option key={summary.plotId} value={summary.plotId}>
                  {summary.plotId} ({summary.remainingKg} kg {isId ? 'tersisa' : 'left'})
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="delivery-kg" className={styles.label}>
              {isId ? 'Berat uji (kg)' : 'Kg to test'}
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
            {submittingDelivery
              ? isId
                ? 'Memeriksa…'
                : 'Checking…'
              : isId
                ? 'Simulasi cek batas panen'
                : 'Simulate yield-cap check'}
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

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{isId ? 'Lahan' : 'Plot'}</th>
                <th>{isId ? 'Luas (ha)' : 'Area (ha)'}</th>
                <th>{isId ? 'Terkirim (kg)' : 'Delivered (kg)'}</th>
                <th>{isId ? 'Batas Musiman (kg)' : 'Season Cap (kg)'}</th>
                <th>{isId ? 'Tersisa (kg)' : 'Remaining (kg)'}</th>
                <th>{isId ? 'Pemakaian' : 'Utilization'}</th>
              </tr>
            </thead>
            <tbody>
              {plotSummaries.map((summary) => {
                const isNearCap = summary.utilizationPct >= 80;
                return (
                  <tr key={summary.plotId}>
                    <td>
                      <strong className={styles.mono}>{summary.plotId}</strong>{' '}
                      <span className={styles.plotRowName}>&mdash; {summary.plotName}</span>
                    </td>
                    <td>{summary.areaHa.toFixed(2)}</td>
                    <td>{summary.deliveredKg} kg</td>
                    <td>{summary.capKg} kg</td>
                    <td>
                      <strong>{summary.remainingKg} kg</strong>
                    </td>
                    <td>
                      <div className={styles.utilCell}>
                        <div className={styles.capBarTrack}>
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
