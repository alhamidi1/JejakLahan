'use client';

import { useState } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import styles from './ImpactCalculator.module.css';

function formatIdr(val: number): string {
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

export default function ImpactCalculator() {
  const { lang } = useLanguage();
  const [crop, setCrop] = useState<'coffee' | 'cocoa'>('coffee');
  const [plotsCount, setPlotsCount] = useState<number>(300);
  const [tonnes, setTonnes] = useState<number>(20);

  // Proposal Table 3.1 exact unit assumptions:
  // Rp 10,000,000 cooperative onboarding (year 1) + Rp 150,000 / plot (year 1)
  // + Rp 250 / kg traced + Rp 20,000 / plot / year seasonal monitoring (year 2+)
  const kgTraced = tonnes * 1000;
  const year1Total = 10_000_000 + plotsCount * 150_000 + kgTraced * 250;
  const year2Total = plotsCount * 20_000 + kgTraced * 250;
  // Indicative FOB green-bean export value (~Rp 85,000/kg coffee, ~Rp 105,000/kg cocoa)
  const pricePerKg = crop === 'coffee' ? 85_000 : 105_000;
  const protectedExportValue = kgTraced * pricePerKg;
  const costRatioPct = ((year1Total / protectedExportValue) * 100).toFixed(2);

  return (
    <div className={styles.card}>
      <div className={styles.left}>
        <div className={styles.cropSwitch} role="group" aria-label="Commodity selector">
          <button
            type="button"
            onClick={() => setCrop('coffee')}
            className={`${styles.cropBtn} ${crop === 'coffee' ? styles.cropBtnActive : ''}`}
          >
            {lang === 'id' ? 'Kopi (HS 0901)' : 'Coffee (HS 0901)'}
          </button>
          <button
            type="button"
            onClick={() => setCrop('cocoa')}
            className={`${styles.cropBtn} ${crop === 'cocoa' ? styles.cropBtnActive : ''}`}
          >
            {lang === 'id' ? 'Kakao (HS 1801)' : 'Cocoa (HS 1801)'}
          </button>
        </div>

        <label className={styles.sliderBlock}>
          <span className={styles.sliderTop}>
            <span>{lang === 'id' ? 'Lahan petani dipetakan' : 'Smallholder plots mapped'}</span>
            <strong>{plotsCount} plots</strong>
          </span>
          <input
            type="range"
            min={50}
            max={1000}
            step={25}
            value={plotsCount}
            onChange={(e) => setPlotsCount(Number(e.target.value))}
            className={styles.slider}
          />
        </label>

        <label className={styles.sliderBlock}>
          <span className={styles.sliderTop}>
            <span>{lang === 'id' ? 'Volume ekspor UE per tahun' : 'Annual EU-bound volume'}</span>
            <strong>{tonnes} tonnes ({kgTraced.toLocaleString('id-ID')} kg)</strong>
          </span>
          <input
            type="range"
            min={5}
            max={100}
            step={5}
            value={tonnes}
            onChange={(e) => setTonnes(Number(e.target.value))}
            className={styles.slider}
          />
        </label>

        <p className={styles.assumptionNote}>
          {lang === 'id'
            ? 'Tarif Proposal §3.1 (asumsi uji pasar): Rp10 jt onboarding koperasi, Rp150 rb/lahan, Rp250/kg, Rp20 rb/lahan/tahun (Tahun 2+). Petani membayar Rp 0.'
            : 'Proposal Table 3.1 assumptions: Rp10M coop onboarding, Rp150k/plot one-off, Rp250/kg traced, Rp20k/plot/yr Year 2+. Farmers always pay Rp 0.'}
        </p>
      </div>

      <div className={styles.right}>
        <div className={styles.kpiHero}>
          <span className={styles.kpiLabel}>
            {lang === 'id'
              ? 'Nilai Ekspor UE yang Dilindungi / Tahun'
              : 'Protected EU Shipment Value / Year'}
          </span>
          <strong className={styles.kpiHeroValue}>{formatIdr(protectedExportValue)}</strong>
          <span className={styles.kpiSub}>
            {lang === 'id'
              ? `Biaya kepatuhan Tahun 1 hanya ${costRatioPct}% dari nilai pengiriman`
              : `Year 1 traceability cost equals ${costRatioPct}% of shipment value`}
          </span>
        </div>

        <div className={styles.metricsGrid}>
          <div className={styles.metricBox}>
            <span>{lang === 'id' ? 'Tahun 1 (Eksportir)' : 'Year 1 Total (Exporter)'}</span>
            <strong>{formatIdr(year1Total)}</strong>
          </div>
          <div className={styles.metricBox}>
            <span>{lang === 'id' ? 'Tahun 2+ Berulang' : 'Year 2+ Recurring'}</span>
            <strong>{formatIdr(year2Total)}</strong>
          </div>
          <div className={`${styles.metricBox} ${styles.farmerZeroBox}`}>
            <span>{lang === 'id' ? 'Biaya Petani (Syariah)' : 'Smallholder Farmer Fee'}</span>
            <strong>Rp 0</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
