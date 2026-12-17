'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import type { RealDelivery, RealLot, RealPlot } from '@/lib/data/seed';
import { getStatusLabelByLang, getStatusStyle, isStatusBlocked } from '@/lib/format/status';
import { getPlotDeliverySummary } from '@/lib/lots';
import type { ScreenResult } from '@/lib/rules/types';
import type { FarmerDirectoryItem } from '@/lib/supabase/store';
import styles from '../app/collection/collection.module.css';

export default function CollectionClient({
  plots,
  screensByPlotId,
  lots,
  deliveries,
  farmers,
  initialFarmerId,
}: {
  plots: RealPlot[];
  screensByPlotId: Record<string, ScreenResult>;
  lots: RealLot[];
  deliveries: RealDelivery[];
  farmers: FarmerDirectoryItem[];
  initialFarmerId?: string;
}) {
  const router = useRouter();
  const { lang } = useLanguage();
  const isId = lang === 'id';
  const [farmerQuery, setFarmerQuery] = useState(initialFarmerId ?? 'F-0201');
  const [lotId, setLotId] = useState(lots[0]?.id ?? 'LOT-KINTAMANI-01');
  const [kgInput, setKgInput] = useState('200');
  const [beanForm, setBeanForm] = useState<'green_bean' | 'parchment' | 'dry_cocoa'>('green_bean');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [qrScanNotice, setQrScanNotice] = useState<string | null>(null);

  const matchedFarmer = useMemo(() => {
    const q = farmerQuery.trim().toLowerCase();
    return (
      farmers.find(
        (f) => f.id.toLowerCase() === q || f.fullName.toLowerCase().includes(q)
      ) ?? null
    );
  }, [farmers, farmerQuery]);

  const linkedPlot = useMemo(() => {
    if (matchedFarmer) {
      return plots.find((p) => p.farmerId === matchedFarmer.id) ?? null;
    }
    return plots.find((p) => p.farmerId.toLowerCase() === farmerQuery.trim().toLowerCase()) ?? null;
  }, [plots, matchedFarmer, farmerQuery]);

  const summary = useMemo(() => {
    if (!linkedPlot) return null;
    return getPlotDeliverySummary(
      {
        id: linkedPlot.id,
        name: linkedPlot.name,
        farmId: linkedPlot.farmId,
        farmName: linkedPlot.farmName,
        areaHa: linkedPlot.areaHa,
        geometry: linkedPlot.geometry,
        mock: true,
        yieldCapKg: linkedPlot.yieldCapKg,
      },
      deliveries
    );
  }, [linkedPlot, deliveries]);

  const kgNum = Number(kgInput) || 0;
  const projectedPct =
    summary && summary.capKg > 0
      ? Math.round(((summary.deliveredKg + kgNum) / summary.capKg) * 100)
      : 0;
  const exceedsCap = summary ? summary.deliveredKg + kgNum > summary.capKg : false;

  const plotScreen = linkedPlot ? screensByPlotId[linkedPlot.id] : undefined;
  const plotStyle = plotScreen ? getStatusStyle(plotScreen.status) : getStatusStyle('yellow');
  const plotIsBlocked = plotScreen ? isStatusBlocked(plotScreen.status) : false;

  async function handleQrScanCheck() {
    if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
      setQrScanNotice(
        isId
          ? 'Pemindai QR kamera berjalan native di Chrome Android; pilih atau ketik ID Petani di bawah ini.'
          : 'Camera QR scan runs natively in Android Chrome; select or type Farmer ID below on desktop/iOS.'
      );
      return;
    }
    setQrScanNotice(
      isId
        ? 'Pilih chip ID Petani di bawah atau pindai kartu QR Petani dengan Chrome Android.'
        : 'Select a registered Farmer ID chip below or scan a printed Farmer QR card with Android Chrome.'
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!linkedPlot) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plotId: linkedPlot.id,
          lotId,
          farmerId: matchedFarmer?.id ?? linkedPlot.farmerId,
          kg: kgNum,
          beanForm,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        remainingKg?: number;
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          kind: 'err',
          text:
            json.error ??
            (isId ? 'Pengiriman ditolak oleh batas panen.' : 'Delivery rejected by yield-cap validation.'),
        });
        return;
      }
      setFeedback({
        kind: 'ok',
        text: isId
          ? `Tercatat ${kgNum} kg ke ${lotId} (sisa batas ${json.remainingKg} kg). Tersinkronisasi langsung.`
          : `Recorded ${kgNum} kg into ${lotId} (${json.remainingKg} kg remaining under cap). Synced live.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        kind: 'err',
        text: isId ? 'Gagal terhubung ke server saat mencatat panen.' : 'Network error recording delivery.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            {isId ? 'TITIK KUMPUL · PENCATATAN PANEN' : 'MOBILE BUYING STATION · COLLECTION POINT'}
          </p>
          <h1 className={styles.title}>
            {isId ? 'Pindai Kartu QR Petani & Catat Panen' : 'Scan Farmer QR Card & Record Harvest'}
          </h1>
          <p className={styles.sub}>
            {isId
              ? 'Cegah pencampuran biji dan pelampauan batas: cek sisa kapasitas 900 kg/ha sebelum menerima biji ke lot ekspor UE.'
              : 'Prevent bean mixing and yield-laundering: check remaining 900 kg/ha capacity before accepting green beans into an EU-bound export lot.'}
          </p>
        </div>
        <Link href="/cooperative" className={styles.lotsLink}>
          {isId ? '← Kembali ke Pusat Koperasi' : '← Back to Cooperative Hub'}
        </Link>
      </header>

      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>{isId ? '1. Cari Petani Terdaftar' : '1. Find Registered Farmer'}</h2>
          <div className={styles.lookupRow}>
            <input
              type="text"
              value={farmerQuery}
              onChange={(e) => setFarmerQuery(e.target.value)}
              placeholder={isId ? 'Masukkan ID Petani (mis. F-0201)' : 'Enter Farmer ID (e.g. F-0201)'}
              className={styles.input}
            />
            <button type="button" onClick={handleQrScanCheck} className={styles.scanBtn}>
              {isId ? 'Pindai QR' : 'QR Scan'}
            </button>
          </div>
          {qrScanNotice && <p className={styles.hint}>{qrScanNotice}</p>}

          <div className={styles.quickList}>
            {farmers.slice(0, 8).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFarmerQuery(f.id)}
                className={`${styles.farmerPill} ${
                  farmerQuery.toUpperCase() === f.id ? styles.farmerPillActive : ''
                }`}
              >
                <span>{f.id}</span>
                <span>{f.fullName.split(' ').slice(0, 2).join(' ')}</span>
              </button>
            ))}
          </div>

          {linkedPlot && summary ? (
            <div className={styles.farmerSummary}>
              <div className={styles.summaryTop}>
                <strong>{matchedFarmer?.fullName ?? linkedPlot.farmerId}</strong>
                <span
                  className={styles.statusPill}
                  style={{
                    color: plotStyle.colorHex,
                    backgroundColor: plotStyle.bgHex,
                    borderColor: plotStyle.borderHex,
                  }}
                >
                  {plotStyle.symbol} {linkedPlot.id} &middot;{' '}
                  {plotScreen ? getStatusLabelByLang(plotScreen.status, lang) : ''}
                </span>
              </div>
              <p className={styles.summaryMeta}>
                {linkedPlot.name} &middot; {linkedPlot.areaHa.toFixed(2)} ha &middot;{' '}
                {linkedPlot.crop.toUpperCase()}
              </p>

              <div className={styles.meterBlock}>
                <div className={styles.meterHead}>
                  <span>
                    {isId ? 'Pemakaian Batas Panen 900 kg/ha/Tahun' : 'Annual 900 kg/ha Yield Cap Usage'}
                  </span>
                  <strong>
                    {summary.deliveredKg + kgNum} / {summary.capKg} kg ({projectedPct}%)
                  </strong>
                </div>
                <div className={styles.meterTrack}>
                  <div
                    className={exceedsCap ? styles.meterFillOver : styles.meterFillOk}
                    style={{ width: `${Math.min(100, projectedPct)}%` }}
                  />
                </div>
                {exceedsCap && (
                  <p className={styles.overWarn}>
                    {isId
                      ? `Peringatan batas panen: menambah ${kgNum} kg melampaui sisa kuota ${summary.remainingKg} kg dan akan ditolak.`
                      : `Over-cap warning: adding ${kgNum} kg exceeds remaining ${summary.remainingKg} kg allowance and will be flagged/refused.`}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className={styles.notFound}>
              {isId
                ? `Tidak ada petani atau lahan yang cocok dengan “${farmerQuery}”.`
                : `No farmer/plot matches “${farmerQuery}”.`}
            </p>
          )}
        </section>

        <section className={styles.card}>
          <h2>{isId ? '2. Catat Panen ke Lot Ekspor' : '2. Log Delivery to Export Lot'}</h2>
          <form onSubmit={handleSubmit} className={styles.form}>
            <label className={styles.field}>
              <span>{isId ? 'Lot Ekspor Tujuan' : 'Destination Export Lot'}</span>
              <select
                value={lotId}
                onChange={(e) => setLotId(e.target.value)}
                className={styles.input}
              >
                {lots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.id} &mdash; {l.name} ({l.crop})
                  </option>
                ))}
              </select>
            </label>

            <div className={styles.twoCol}>
              <label className={styles.field}>
                <span>{isId ? 'Berat Panen (kg)' : 'Weight Delivered (kg)'}</span>
                <input
                  type="number"
                  min={1}
                  step="1"
                  required
                  value={kgInput}
                  onChange={(e) => setKgInput(e.target.value)}
                  className={styles.input}
                />
              </label>

              <label className={styles.field}>
                <span>{isId ? 'Bentuk Biji' : 'Bean Form'}</span>
                <select
                  value={beanForm}
                  onChange={(e) =>
                    setBeanForm(e.target.value as 'green_bean' | 'parchment' | 'dry_cocoa')
                  }
                  className={styles.input}
                >
                  <option value="green_bean">{isId ? 'Biji Kopi Hijau (Green Bean)' : 'Green Coffee Bean'}</option>
                  <option value="parchment">{isId ? 'Gabah Kopi (Parchment)' : 'Coffee Parchment'}</option>
                  <option value="dry_cocoa">{isId ? 'Kakao Fermentasi Kering' : 'Dry Fermented Cocoa'}</option>
                </select>
              </label>
            </div>

            {plotIsBlocked && (
              <div role="note" className={styles.blockAlert}>
                {isId
                  ? `Peringatan: Lahan ${linkedPlot?.id} berstatus Diblokir (R1). Memasukkan panen dari lahan ini akan otomatis memblokir seluruh lot tujuan.`
                  : `Warning: Plot ${linkedPlot?.id} is Blocked (R1). Linking beans from this plot will automatically block the destination lot from EU export.`}
              </div>
            )}

            {feedback && (
              <div
                role="status"
                className={feedback.kind === 'ok' ? styles.okBanner : styles.errBanner}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={!linkedPlot || submitting}
              className={styles.submitBtn}
            >
              {submitting
                ? isId
                  ? 'Menyimpan & Memeriksa Batas Panen...'
                  : 'Saving & Checking Yield Cap...'
                : exceedsCap
                  ? isId
                    ? 'Coba Simpan (Akan Ditolak Melebihi Batas)'
                    : 'Attempt Save (Will Flag Over-Cap)'
                  : isId
                    ? 'Simpan Pengiriman ke Supabase'
                    : 'Record Delivery to Supabase'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
