'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import styles from './BeforeAfterSlider.module.css';

interface BenchmarkPair {
  id: 'R01' | 'R02';
  title: string;
  areaHa: number;
  coords: string;
  beforeImg: string;
  afterImg: string;
  beforeLabel: string;
  afterLabel: string;
  findingEn: string;
  findingId: string;
}

const PAIRS: BenchmarkPair[] = [
  {
    id: 'R01',
    title: 'R01 · Lampung Barat Boundary',
    areaHa: 4.89,
    coords: '-5.30192, 104.06734',
    beforeImg: '/evidence/r01-before-2021-06-27.jpg',
    afterImg: '/evidence/r01-after-2025-07-11.jpg',
    beforeLabel: '27 Jun 2021 — Intact Canopy',
    afterLabel: '11 Jul 2025 — Cleared Land',
    findingEn: 'Blocked by Rule R1: 2.14 ha post-2020 tree cover loss (Hansen/UMD GLAD v1.13).',
    findingId: 'Diblokir Aturan R1: kehilangan tutupan pohon 2,14 ha pasca-2020 (Hansen/UMD GLAD v1.13).',
  },
  {
    id: 'R02',
    title: 'R02 · Lampung Barat Clearing',
    areaHa: 5.82,
    coords: '-5.30737, 104.08200',
    beforeImg: '/evidence/r02-before-2021-06-27.jpg',
    afterImg: '/evidence/r02-after-2025-07-11.jpg',
    beforeLabel: '27 Jun 2021 — Intact Canopy',
    afterLabel: '11 Jul 2025 — Cleared Land',
    findingEn: 'Blocked by Rule R1: 3.45 ha forest clearing detected after 31 Dec 2020 cut-off.',
    findingId: 'Diblokir Aturan R1: pembukaan hutan 3,45 ha terdeteksi setelah batas 31 Des 2020.',
  },
];

export default function BeforeAfterSlider() {
  const { lang } = useLanguage();
  const [selectedId, setSelectedId] = useState<'R01' | 'R02'>('R01');
  const [splitPct, setSplitPct] = useState<number>(52);

  const pair = PAIRS.find((p) => p.id === selectedId) ?? PAIRS[0];

  return (
    <div className={styles.wrap}>
      <div className={styles.headerRow}>
        <div className={styles.tabs} role="tablist" aria-label="Ground-truth plots">
          {PAIRS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === selectedId}
              onClick={() => setSelectedId(item.id)}
              className={`${styles.tabBtn} ${item.id === selectedId ? styles.tabBtnActive : ''}`}
            >
              {item.title} ({item.areaHa} ha)
            </button>
          ))}
        </div>

        <Link href={`/explore?plot=${pair.id}`} className={styles.inspectLink}>
          {lang === 'id' ? `Buka ${pair.id} di Peta →` : `Inspect ${pair.id} in 3D Map →`}
        </Link>
      </div>

      <div className={styles.compareFrame}>
        {/* Base (After 2025) */}
        <Image
          src={pair.afterImg}
          alt={`${pair.title} after clearing (${pair.afterLabel})`}
          fill
          sizes="(max-width: 900px) 100vw, 760px"
          className={styles.img}
        />

        {/* Clipped overlay (Before 2021) */}
        <div
          className={styles.beforeClip}
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        >
          <Image
            src={pair.beforeImg}
            alt={`${pair.title} before clearing (${pair.beforeLabel})`}
            fill
            sizes="(max-width: 900px) 100vw, 760px"
            className={styles.img}
          />
        </div>

        <div className={styles.dividerLine} style={{ left: `${splitPct}%` }}>
          <span className={styles.dividerHandle} aria-hidden="true">
            ↔
          </span>
        </div>

        <span className={`${styles.dateBadge} ${styles.leftBadge}`}>{pair.beforeLabel}</span>
        <span className={`${styles.dateBadge} ${styles.rightBadge}`}>{pair.afterLabel}</span>
      </div>

      <div className={styles.controlsBar}>
        <label className={styles.rangeLabel}>
          <span>{lang === 'id' ? 'Geser pembanding tahun:' : 'Slide timeline comparison:'}</span>
          <input
            type="range"
            min={5}
            max={95}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            aria-label="Before and after imagery comparison slider"
            className={styles.rangeInput}
          />
        </label>
        <div className={styles.findingText}>
          <code>{pair.coords}</code> · {lang === 'id' ? pair.findingId : pair.findingEn}
        </div>
      </div>
    </div>
  );
}
