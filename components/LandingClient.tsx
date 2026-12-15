'use client';

import Image from 'next/image';
import Link from 'next/link';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import HeroTerrain3D from '@/components/HeroTerrain3D';
import ImpactCalculator from '@/components/ImpactCalculator';
import { useLanguage } from '@/components/LanguageProvider';
import type { RealLot, RealPlot } from '@/lib/data/seed';
import { isStatusBlocked, isStatusReady, isStatusReview } from '@/lib/format/status';
import type { ScreenResult } from '@/lib/rules/types';
import styles from '../app/page.module.css';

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
    const st = screensByPlotId[p.id]?.status;
    return st ? isStatusReady(st) : false;
  }).length;
  const reviewCount = plots.filter((p) => {
    const st = screensByPlotId[p.id]?.status;
    return st ? isStatusReview(st) : false;
  }).length;
  const blockedCount = plots.filter((p) => {
    const st = screensByPlotId[p.id]?.status;
    return st ? isStatusBlocked(st) : false;
  }).length;

  const coffeeCount = plots.filter((p) => p.crop === 'coffee').length;
  const cocoaCount = plots.filter((p) => p.crop === 'cocoa').length;

  return (
    <div className={styles.page}>
      {/* SECTION 1: CINEMATIC 3D HERO STAGE */}
      <section className={styles.heroSection}>
        <div className={styles.heroBgGlow} aria-hidden="true" />
        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <div className={styles.kickerPill}>
              <span className={styles.kickerTeam}>TEAM TERRATRACE · UII GRAND FINAL</span>
              <span className={styles.kickerText}>{t('heroKicker')}</span>
            </div>

            <h1 className={styles.heroTitle}>
              {t('heroTitleTop')}
              <span className={styles.heroTitleGold}>{t('heroTitleGold')}</span>
            </h1>

            <p className={styles.heroLead}>{t('heroLead')}</p>
            <p className={styles.heroForWho}>{t('heroForWho')}</p>

            <div className={styles.deadlineStrip}>
              <span className={styles.deadlineBadge}>30 Dec 2026</span>
              <span className={styles.deadlineText}>{t('heroDeadlineNote')}</span>
            </div>

            <div className={styles.ctaRow}>
              <Link href="/login" className={styles.primaryCta}>
                {t('ctaWorkspace')} &rarr;
              </Link>
              <Link href="/explore" className={styles.secondaryCta}>
                {t('ctaExplorer')}
              </Link>
              <Link href="/passport/LOT-KINTAMANI-01" className={styles.ghostCta}>
                {t('ctaPassport')}
              </Link>
            </div>

            <div className={styles.liveStatsBar}>
              <div className={styles.statCell}>
                <strong>{plots.length}</strong>
                <span>{lang === 'id' ? 'Lahan Terlacak' : 'Screened Plots'}</span>
              </div>
              <div className={styles.statCell}>
                <strong style={{ color: '#4ADE80' }}>{readyCount}</strong>
                <span>{lang === 'id' ? 'Siap Ekspor' : 'EU-Ready'}</span>
              </div>
              <div className={styles.statCell}>
                <strong style={{ color: '#FBBF24' }}>{reviewCount}</strong>
                <span>{lang === 'id' ? 'Perlu Tinjauan' : 'In Review'}</span>
              </div>
              <div className={styles.statCell}>
                <strong style={{ color: '#F87171' }}>{blockedCount}</strong>
                <span>{lang === 'id' ? 'Diblokir R1' : 'Blocked (R1)'}</span>
              </div>
              <div className={styles.statCell}>
                <strong>
                  {coffeeCount} / {cocoaCount}
                </strong>
                <span>{lang === 'id' ? 'Kopi / Kakao' : 'Coffee / Cocoa'}</span>
              </div>
            </div>
          </div>

          <div className={styles.heroVisualCol}>
            <HeroTerrain3D plots={plots} screensByPlotId={screensByPlotId} />
          </div>
        </div>
      </section>

      {/* SECTION 2: 4-STEP PLOT-TO-LOT TRACEABILITY FLOW */}
      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.numBadge}>03</span>
          <div>
            <p className={styles.eyebrow}>
              {lang === 'id' ? 'ALUR KETELUSURAN END-TO-END' : 'HOW IT WORKS'}
            </p>
            <h2 className={styles.sectionTitle}>
              {lang === 'id'
                ? 'Dari koordinat petani hingga paspor ekspor Uni Eropa'
                : 'Four verified steps from smallholder field to EU border'}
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

      {/* SECTION 3: REAL ORIGINS SHOWCASE + EDITORIAL IMAGERY */}
      <section className={styles.section}>
        <div className={styles.originsGrid}>
          <div className={styles.originEditorialCard}>
            <div className={styles.originImgWrap}>
              <Image
                src="/images/hero-coffee-cocoa.jpg"
                alt="Indonesian coffee cherries, roasted Arabica beans, and split cocoa pod on volcanic espresso slate"
                fill
                sizes="(max-width: 900px) 100vw, 480px"
                className={styles.originImg}
              />
            </div>
            <div className={styles.originBody}>
              <span className={styles.originTag}>DUAL COMMODITY TRACEABILITY</span>
              <h3>
                {lang === 'id'
                  ? '30% kopi & 18% kakao Indonesia menuju pasar UE'
                  : '30% of Indonesia’s coffee & 18% of cocoa exports rely on EU market access'}
              </h3>
              <p>
                {lang === 'id'
                  ? 'Satu platform melayani HS 0901 (Kopi) dan HS 1801 (Kakao) dari tingkat koperasi desa hingga kontainer ekspor.'
                  : 'One unified platform covers HS 0901 (Coffee) and HS 1801 (Cocoa), linking smallholder farmer IDs to exporter lots without bean mixing.'}
              </p>
            </div>
          </div>

          <div className={styles.originEditorialCard}>
            <div className={styles.originImgWrap}>
              <Image
                src="/images/origin-kintamani.jpg"
                alt="Sunrise over Kintamani Bali volcanic highland shade coffee terraces"
                fill
                sizes="(max-width: 900px) 100vw, 480px"
                className={styles.originImg}
              />
            </div>
            <div className={styles.originBody}>
              <span className={styles.originTag}>HS 0901 · KINTAMANI &amp; TEMANGGUNG</span>
              <h3>Koperasi Kopi Kintamani</h3>
              <p>
                {lang === 'id'
                  ? 'Plot C-01 & C-02 lolos aturan R1–R4 dan membentuk LOT-KINTAMANI-01 siap ekspor ke Hamburg.'
                  : 'Verified green shade-grown plots form LOT-KINTAMANI-01 with EU GeoJSON geometry and a scannable buyer passport.'}
              </p>
              <Link href="/passport/LOT-KINTAMANI-01" className={styles.cardLink}>
                Open LOT-KINTAMANI-01 Passport &rarr;
              </Link>
            </div>
          </div>

          <div className={styles.originEditorialCard}>
            <div className={styles.originImgWrap}>
              <Image
                src="/images/origin-luwu.jpg"
                alt="Smallholder agroforestry cocoa pods in Luwu, South Sulawesi"
                fill
                sizes="(max-width: 900px) 100vw, 480px"
                className={styles.originImg}
              />
            </div>
            <div className={styles.originBody}>
              <span className={styles.originTag}>HS 1801 · LUWU, SOUTH SULAWESI</span>
              <h3>Koperasi Kakao Luwu</h3>
              <p>
                {lang === 'id'
                  ? 'Plot kakao K-01 & K-02 terlacak dari kartu petani hingga ekspor LOT-LUWU-COCOA-01 tanpa biaya petani.'
                  : 'Smallholder cocoa deliveries checked against 900 kg/ha yield caps form LOT-LUWU-COCOA-01 bound for Antwerp.'}
              </p>
              <Link href="/passport/LOT-LUWU-COCOA-01" className={styles.cardLink}>
                Open LOT-LUWU-COCOA-01 Passport &rarr;
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: GROUND-TRUTH R01 & R02 BEFORE / AFTER SLIDER */}
      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.numBadge}>04</span>
          <div>
            <p className={styles.eyebrow}>{t('proofBadge')}</p>
            <h2 className={styles.sectionTitle}>{t('proofHeading')}</h2>
            <p className={styles.sectionSub}>{t('proofSub')}</p>
          </div>
        </div>
        <BeforeAfterSlider />
      </section>

      {/* SECTION 5: INTERACTIVE EXPORT ECONOMICS CALCULATOR */}
      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <span className={styles.numBadge}>05</span>
          <div>
            <p className={styles.eyebrow}>{t('calcBadge')}</p>
            <h2 className={styles.sectionTitle}>{t('calcHeading')}</h2>
            <p className={styles.sectionSub}>{t('calcSub')}</p>
          </div>
        </div>
        <ImpactCalculator />
      </section>

      {/* SECTION 6: SHARIA & FAIR-TRADE AKAD PILLAR + UU PDP */}
      <section className={styles.shariaSection}>
        <div className={styles.shariaInner}>
          <div className={styles.shariaCopy}>
            <span className={styles.eyebrow}>{t('shariaBadge')}</span>
            <h2 className={styles.shariaTitle}>{t('shariaHeading')}</h2>
            <p className={styles.shariaBody}>{t('shariaBody')}</p>
          </div>
          <div className={styles.shariaPillars}>
            <div className={styles.pillarBox}>
              <strong>Rp 0 Farmer Fee</strong>
              <span>
                {lang === 'id'
                  ? 'Petani dibebaskan dari biaya pemetaan & paspor.'
                  : 'Smallholders never pay to map plots or access EU buyers.'}
              </span>
            </div>
            <div className={styles.pillarBox}>
              <strong>Zero-Gharar Audit Trail</strong>
              <span>
                {lang === 'id'
                  ? 'Setiap keputusan menyebut dataset, versi, tanggal & SHA-256.'
                  : 'Deterministic rules cite open datasets, check date, & SHA-256 hash.'}
              </span>
            </div>
            <div className={styles.pillarBox}>
              <strong>UU PDP Consent Lock</strong>
              <span>
                {lang === 'id'
                  ? 'Nama & nomor petani tersembunyi di tampilan publik.'
                  : 'Farmer PII encrypted in cooperative view; buyer passports show Farmer ID codes only.'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: LIVE LOTS & TEAM CREDITS */}
      <section className={styles.section}>
        <div className={styles.lotsStripHeader}>
          <div>
            <p className={styles.eyebrow}>LIVE PUBLIC PASSPORTS</p>
            <h2 className={styles.sectionTitle}>
              {lang === 'id'
                ? 'Uji pemblokiran otomatis & paspor pembeli langsung'
                : 'Inspect live ready & blocked export lots'}
            </h2>
          </div>
          <Link href="/login" className={styles.primaryCta}>
            {t('ctaWorkspace')} &rarr;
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
              Maya Zeyad Ahmed Qasimi (Architecture, Satellite Rules &amp; AI) &middot; Abdullah Al-Hamidi
              (Business Model, Deployment &amp; Supabase Platform) &middot; Aisha Azamat (Field Research, UU PDP &amp; Ethics)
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
