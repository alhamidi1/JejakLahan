'use client';

import Image from 'next/image';
import Link from 'next/link';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import { useLanguage } from '@/components/LanguageProvider';
import type { RealLot, RealPlot } from '@/lib/data/seed';
import {
  getStatusLabelByLang,
  getStatusStyle,
  isStatusBlocked,
  isStatusReady,
  isStatusReview,
} from '@/lib/format/status';
import type { ScreenResult } from '@/lib/rules/types';
import styles from '../app/page.module.css';

const PREVIEW_PLOT_IDS = ['C-01', 'K-01', 'R01'] as const;

export default function LandingClient({
  plots,
  screensByPlotId,
  lots,
}: {
  plots: RealPlot[];
  screensByPlotId: Record<string, ScreenResult>;
  lots: RealLot[];
}) {
  const { lang, t } = useLanguage();

  const readyCount = plots.filter((p) => {
    const s = screensByPlotId[p.id];
    return s ? isStatusReady(s.status) : false;
  }).length;
  const reviewCount = plots.filter((p) => {
    const s = screensByPlotId[p.id];
    return s ? isStatusReview(s.status) : false;
  }).length;
  const blockedCount = plots.filter((p) => {
    const s = screensByPlotId[p.id];
    return s ? isStatusBlocked(s.status) : false;
  }).length;

  const previewPlots = PREVIEW_PLOT_IDS.map((id) => plots.find((p) => p.id === id)).filter(
    (p): p is RealPlot => Boolean(p),
  );
  const shownPlots = previewPlots.length > 0 ? previewPlots : plots.slice(0, 3);

  return (
    <div className={styles.page}>
      {/* SECTION 1: CLEAN 2-COLUMN B2B HERO */}
      <section className={styles.heroSection}>
        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <span className={styles.kickerPill}>
              {lang === 'id'
                ? 'Kepatuhan EUDR · Kopi (HS 0901) & Kakao (HS 1801)'
                : 'EUDR Compliance · Coffee (HS 0901) & Cocoa (HS 1801)'}
            </span>

            <h1 className={styles.heroTitle}>
              {lang === 'id' ? 'Setiap Asal Punya Cerita.' : 'Every Origin Has A Story.'}
              <span className={styles.heroTitleAccent}>
                {lang === 'id' ? 'Siap telusur untuk pasar UE.' : 'Make it EU-traceable.'}
              </span>
            </h1>

            <p className={styles.heroLead}>
              {lang === 'id'
                ? 'JejakLahan membantu koperasi dan eksportir Indonesia memetakan lahan petani kecil, memeriksa kehilangan hutan satelit pasca-2020, dan mengekspor berkas GeoJSON serta paspor QR siap audit Uni Eropa.'
                : 'JejakLahan helps Indonesian cooperatives and exporters map smallholder plots, screen satellite forest loss after 2020, and export EU-ready GeoJSON files and QR buyer passports.'}
            </p>

            <div className={styles.ctaRow}>
              <Link href="/login" className={styles.primaryCta}>
                {lang === 'id' ? 'Buka Ruang Kerja Demo →' : 'Open Demo Workspace →'}
              </Link>
              <Link href="/passport/LOT-KINTAMANI-01" className={styles.secondaryCta}>
                {lang === 'id' ? 'Lihat Contoh Paspor' : 'View Sample Passport'}
              </Link>
            </div>

            <div className={styles.trustRow}>
              <span>30 Dec 2026 EUDR Deadline</span>
              <span aria-hidden="true">&middot;</span>
              <span>Rp 0 Farmer Fee</span>
              <span aria-hidden="true">&middot;</span>
              <span>Global Forest Watch Data</span>
            </div>
          </div>

          <div className={styles.heroVisualCol}>
            <div className={styles.previewCard}>
              <div className={styles.previewHeader}>
                <span className={styles.previewTitle}>
                  {lang === 'id' ? 'Ringkasan Pemindaian Langsung' : 'Live Screening Snapshot'}
                </span>
                <span className={styles.previewCounts}>
                  {readyCount} {t('statusReady')} &middot; {reviewCount} Review &middot;{' '}
                  {blockedCount} {t('statusBlocked')}
                </span>
              </div>

              <div className={styles.previewImageWrap}>
                <Image
                  src="/images/origin-kintamani.jpg"
                  alt="Kintamani Bali smallholder coffee highland terraces"
                  fill
                  sizes="(max-width: 960px) 100vw, 520px"
                  className={styles.previewImage}
                  priority
                />
                <span className={styles.previewImgTag}>
                  Koperasi Kopi Kintamani &middot; HS 0901
                </span>
              </div>

              <ul className={styles.previewRows}>
                {shownPlots.map((plot) => {
                  const screen = screensByPlotId[plot.id];
                  const style = screen ? getStatusStyle(screen.status) : null;
                  return (
                    <li key={plot.id} className={styles.previewRow}>
                      <div className={styles.previewPlotInfo}>
                        <span className={styles.previewPlotId}>{plot.id}</span>
                        <div>
                          <div className={styles.previewPlotName}>{plot.name}</div>
                          <div className={styles.previewPlotMeta}>
                            {plot.region} &middot; {plot.areaHa.toFixed(2)} ha
                          </div>
                        </div>
                      </div>
                      {screen && style && (
                        <span
                          className={styles.statusPill}
                          style={{
                            color: style.colorHex,
                            backgroundColor: style.bgHex,
                            borderColor: style.borderHex,
                          }}
                        >
                          {style.symbol} {getStatusLabelByLang(screen.status, lang)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>

              <div className={styles.previewFooter}>
                <Link href="/explore" className={styles.cardLink}>
                  {lang === 'id'
                    ? 'Periksa semua lahan di peta satelit →'
                    : 'Inspect all plots on satellite map →'}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: HOW IT WORKS (4 CONCISE STEPS) */}
      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.numBadge}>02</span>
          <div>
            <p className={styles.eyebrow}>
              {lang === 'id' ? 'ALUR KERJA RINGKAS' : 'HOW IT WORKS'}
            </p>
            <h2 className={styles.sectionTitle}>
              {lang === 'id'
                ? 'Empat langkah terverifikasi dari kebun ke perbatasan UE'
                : 'Four verified steps from smallholder plot to EU border'}
            </h2>
          </div>
        </div>

        <div className={styles.stepsGrid}>
          <Link href="/login" className={styles.stepCard}>
            <span className={styles.stepNum}>01</span>
            <h3>{t('step1Title')}</h3>
            <p>{t('step1Desc')}</p>
          </Link>
          <Link href="/explore" className={styles.stepCard}>
            <span className={styles.stepNum}>02</span>
            <h3>{t('step2Title')}</h3>
            <p>{t('step2Desc')}</p>
          </Link>
          <Link href="/login" className={styles.stepCard}>
            <span className={styles.stepNum}>03</span>
            <h3>{t('step3Title')}</h3>
            <p>{t('step3Desc')}</p>
          </Link>
          <Link href="/passport/LOT-KINTAMANI-01" className={styles.stepCard}>
            <span className={styles.stepNum}>04</span>
            <h3>{t('step4Title')}</h3>
            <p>{t('step4Desc')}</p>
          </Link>
        </div>
      </section>

      {/* SECTION 3: REAL SATELLITE PROOF (BEFORE / AFTER SLIDER ONLY) */}
      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.numBadge}>03</span>
          <div>
            <p className={styles.eyebrow}>
              {lang === 'id' ? 'BUKTI SATELIT NYATA' : 'REAL SATELLITE PROOF'}
            </p>
            <h2 className={styles.sectionTitle}>{t('proofHeading')}</h2>
            <p className={styles.sectionSub}>{t('proofSub')}</p>
          </div>
        </div>
        <BeforeAfterSlider />
      </section>

      {/* SECTION 4: LIVE PUBLIC PASSPORTS + COMPACT FOOTER */}
      <section className={styles.section}>
        <div className={styles.lotsStripHeader}>
          <div>
            <p className={styles.eyebrow}>
              {lang === 'id' ? 'PASPOR EKSPOR PUBLIK' : 'TRY LIVE PASSPORTS'}
            </p>
            <h2 className={styles.sectionTitle}>
              {lang === 'id'
                ? 'Uji lot siap ekspor dan lot terblokir otomatis'
                : 'Inspect live ready & blocked export lots'}
            </h2>
          </div>
          <Link href="/how" className={styles.secondaryCta}>
            {lang === 'id'
              ? 'Baca Aturan EUDR, Kalkulator ROI & Akad Syariah →'
              : 'Read EUDR rules, ROI calculator & Sharia Akad →'}
          </Link>
        </div>

        <div className={styles.lotCardsGrid}>
          {lots.map((lot) => (
            <Link
              key={lot.id}
              href={`/passport/${encodeURIComponent(lot.id)}`}
              className={styles.lotPreviewCard}
            >
              <div className={styles.lotPreviewTop}>
                <span className={styles.lotIdTag}>{lot.id}</span>
                <span className={styles.hsBadge}>HS {lot.hsCode}</span>
              </div>
              <h3>{lot.name}</h3>
              <p className={styles.lotMeta}>
                {lot.buyerLabel} &middot; {lot.plotIds.length} plots
              </p>
              <span className={styles.cardLink}>Open QR Passport &rarr;</span>
            </Link>
          ))}
        </div>

        <footer className={styles.footerCredits}>
          <div>
            <strong>Team TerraTrace · Fakultas Teknologi Industri, Universitas Islam Indonesia (UII)</strong>
            <p>
              Maya Zeyad Ahmed Qasimi &middot; Abdullah Al-Hamidi &middot; Aisha Azamat
            </p>
          </div>
          <div className={styles.sdgBadges}>
            <span>SDG 8 · Decent Work</span>
            <span>SDG 12 · Responsible Production</span>
            <span>SDG 15 · Life on Land</span>
          </div>
        </footer>
      </section>
    </div>
  );
}
