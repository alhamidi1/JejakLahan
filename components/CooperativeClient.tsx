'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import type { RealDelivery, RealLot, RealPlot } from '@/lib/data/seed';
import { getStatusLabelByLang, getStatusStyle } from '@/lib/format/status';
import type { ScreenResult } from '@/lib/rules/types';
import type { FarmerDirectoryItem } from '@/lib/supabase/store';
import styles from '../app/cooperative/cooperative.module.css';

export default function CooperativeClient({
  farmers,
  plots,
  screensByPlotId,
  deliveries,
  lots,
  userRoleLabel,
}: {
  farmers: FarmerDirectoryItem[];
  plots: RealPlot[];
  screensByPlotId: Record<string, ScreenResult>;
  deliveries: RealDelivery[];
  lots: RealLot[];
  userRoleLabel: string;
}) {
  const { lang } = useLanguage();

  const stats = useMemo(() => {
    const consentedCount = farmers.filter((f) => f.consentSigned).length;
    const totalKg = deliveries.reduce((acc, d) => acc + d.kg, 0);
    const totalSeasonCapKg = plots.reduce((acc, p) => acc + p.yieldCapKg, 0);
    return {
      farmerCount: farmers.length,
      consentedCount,
      plotCount: plots.length,
      totalKg,
      totalSeasonCapKg,
    };
  }, [farmers, deliveries, plots]);

  const lotNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of lots) {
      m.set(l.id, l.name);
    }
    return m;
  }, [lots]);

  const plotById = useMemo(() => {
    const m = new Map<string, RealPlot>();
    for (const p of plots) {
      m.set(p.id, p);
    }
    return m;
  }, [plots]);

  const isId = lang === 'id';

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            {userRoleLabel} &middot; {isId ? 'PUSAT KOPERASI' : 'COOPERATIVE HUB'}
          </p>
          <h1 className={styles.title}>
            {isId
              ? 'Daftar Anggota, Kartu QR & Catatan Panen'
              : 'Member Registry, QR Cards & Harvest Collection'}
          </h1>
          <p className={styles.sub}>
            {isId
              ? 'Kelola persetujuan data UU PDP petani kecil, cetak kartu QR ID Petani terlaminasi, dan catat panen sesuai kapasitas musiman 900 kg/ha.'
              : "Manage smallholder UU PDP data-sharing consent, print laminated Farmer ID QR cards, and log harvest deliveries against each plot's 900 kg/ha seasonal capacity."}
          </p>
        </div>

        <div className={styles.quickActions}>
          <Link href="/collection" className={styles.primaryAction}>
            {isId ? 'Catat Pengiriman Panen →' : 'Record Harvest Delivery →'}
          </Link>
          <Link href="/dashboard/cards" className={styles.outlineAction}>
            {isId ? 'Cetak Kartu QR Petani A4 →' : 'Print A4 Farmer QR Cards →'}
          </Link>
        </div>
      </header>

      <section className={styles.kpiGrid} aria-label={isId ? 'Ringkasan koperasi' : 'Cooperative summary'}>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>{isId ? 'Petani Terdaftar' : 'Registered Farmers'}</span>
          <strong className={styles.kpiValue}>{stats.farmerCount}</strong>
          <span className={styles.kpiHint}>
            {isId ? 'Anggota petani kecil aktif' : 'Active smallholder members'}
          </span>
        </article>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>{isId ? 'Persetujuan UU PDP' : 'UU PDP Consent'}</span>
          <strong className={styles.kpiValue}>
            {stats.consentedCount} / {stats.farmerCount}
          </strong>
          <span className={styles.kpiHint}>
            {isId
              ? 'Ditandatangani sebelum pemetaan GPS (Rp 0 biaya petani)'
              : 'Signed before GPS capture (Rp 0 farmer fee)'}
          </span>
        </article>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>
            {isId ? 'Lahan Koperasi Terpetakan' : 'Mapped Cooperative Plots'}
          </span>
          <strong className={styles.kpiValue}>{stats.plotCount}</strong>
          <span className={styles.kpiHint}>
            {isId ? 'Tertaut ke ID petani anggota' : 'Linked to member farmer IDs'}
          </span>
        </article>
        <article className={styles.kpiCard}>
          <span className={styles.kpiLabel}>{isId ? 'Panen Tercatat' : 'Harvest Logged'}</span>
          <strong className={styles.kpiValue}>{stats.totalKg.toLocaleString('en-US')} kg</strong>
          <span className={styles.kpiHint}>
            {isId
              ? `dari batas panen musiman ${stats.totalSeasonCapKg.toLocaleString('en-US')} kg`
              : `of ${stats.totalSeasonCapKg.toLocaleString('en-US')} kg season yield cap`}
          </span>
        </article>
      </section>

      <section className={styles.card} aria-label="Cooperative Member and UU PDP Consent Registry">
        <div className={styles.cardHeader}>
          <div>
            <h2>
              {isId
                ? 'Daftar Anggota Koperasi & Persetujuan UU PDP'
                : 'Cooperative Member & UU PDP Consent Registry'}
            </h2>
            <p>
              {isId
                ? 'Nama lengkap dan nomor telepon petani hanya dapat dilihat oleh petugas koperasi terdaftar dan disembunyikan dari paspor pembeli UE publik.'
                : 'Personal farmer names and phone numbers stay restricted to signed-in cooperative officers and are excluded from public EU buyer passports.'}
            </p>
          </div>
          <Link href="/dashboard/cards" className={styles.outlineAction}>
            {isId ? 'Buka Kartu QR A4 Siap Cetak →' : 'Open Printable A4 QR Cards →'}
          </Link>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{isId ? 'ID Petani' : 'Farmer ID'}</th>
                <th>{isId ? 'Nama Petani' : 'Farmer Name'}</th>
                <th>{isId ? 'Telepon' : 'Phone'}</th>
                <th>{isId ? 'Koperasi' : 'Cooperative'}</th>
                <th>{isId ? 'Persetujuan UU PDP' : 'UU PDP Consent'}</th>
                <th>{isId ? 'Lahan Terpetakan & Status' : 'Mapped Plot & Status'}</th>
                <th>{isId ? 'Titik Kumpul' : 'Collection'}</th>
              </tr>
            </thead>
            <tbody>
              {farmers.map((f) => {
                const plot = plots.find((p) => p.farmerId === f.id);
                const sc = plot ? screensByPlotId[plot.id] : undefined;
                const st = sc ? getStatusStyle(sc.status) : null;
                return (
                  <tr key={f.id}>
                    <td className={styles.mono}>{f.id}</td>
                    <td>{f.fullName}</td>
                    <td className={styles.mono}>{f.phone ?? '—'}</td>
                    <td>{f.cooperativeName}</td>
                    <td>
                      {f.consentSigned
                        ? `${isId ? 'Ditandatangani' : 'Signed'} (${f.consentVersion})`
                        : isId
                          ? 'Menunggu'
                          : 'Pending'}
                    </td>
                    <td>
                      {plot ? (
                        <span>
                          <strong>{plot.id}</strong> ({plot.areaHa.toFixed(2)} ha)
                          {st && sc ? (
                            <span
                              style={{
                                color: st.colorHex,
                                fontWeight: 700,
                                marginLeft: '0.45rem',
                              }}
                            >
                              {st.symbol} {getStatusLabelByLang(sc.status, lang)}
                            </span>
                          ) : null}
                        </span>
                      ) : isId ? (
                        'Belum dipetakan'
                      ) : (
                        'Not mapped yet'
                      )}
                    </td>
                    <td>
                      <Link
                        href={`/collection?farmerId=${encodeURIComponent(f.id)}`}
                        className={styles.rowAction}
                      >
                        {isId ? 'Catat Panen →' : 'Log Harvest →'}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.card} aria-label="Recent Harvest Deliveries">
        <div className={styles.cardHeader}>
          <div>
            <h2>{isId ? 'Pengiriman Panen Terbaru' : 'Recent Harvest Deliveries'}</h2>
            <p>
              {isId
                ? 'Catatan timbangan di titik kumpul yang tertaut ke lahan terpetakan dengan pengawasan batas 900 kg/ha.'
                : 'Buying-station weight entries linked to screened farm plots under the 900 kg/ha season cap.'}
            </p>
          </div>
          <Link href="/collection" className={styles.primaryAction}>
            {isId ? '+ Catat Pengiriman' : '+ Record Delivery'}
          </Link>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{isId ? 'ID Pengiriman' : 'Delivery ID'}</th>
                <th>{isId ? 'Lahan' : 'Plot'}</th>
                <th>{isId ? 'ID Petani' : 'Farmer ID'}</th>
                <th>{isId ? 'Berat' : 'Weight'}</th>
                <th>{isId ? 'Bentuk Biji' : 'Form'}</th>
                <th>{isId ? 'Lot Tujuan' : 'Assigned Lot'}</th>
                <th>{isId ? 'Tanggal' : 'Recorded'}</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.map((d) => {
                const plot = plotById.get(d.plotId);
                return (
                  <tr key={d.id}>
                    <td className={styles.mono}>{d.id}</td>
                    <td>
                      <strong>{d.plotId}</strong>
                      {plot ? ` · ${plot.name}` : ''}
                    </td>
                    <td className={styles.mono}>{d.farmerId}</td>
                    <td>
                      <strong>{d.kg.toLocaleString('en-US')} kg</strong>
                    </td>
                    <td>{d.beanForm.replace('_', ' ')}</td>
                    <td>
                      <span className={styles.mono}>{d.lotId}</span>
                      {lotNameById.has(d.lotId) ? ` · ${lotNameById.get(d.lotId)}` : ''}
                    </td>
                    <td>{d.deliveredAt.slice(0, 10)}</td>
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
