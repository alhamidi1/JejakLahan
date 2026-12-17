'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import { useLanguage } from '@/components/LanguageProvider';
import type { RealLot, RealPlot } from '@/lib/data/seed';
import {
  formatCheckDate,
  getStatusLabelByLang,
  getStatusPresentation,
  getStatusStyle,
  isStatusBlocked,
  isStatusReady,
  isStatusReview,
} from '@/lib/format/status';
import type { ScreenResult } from '@/lib/rules/types';
import styles from '../app/page.module.css';

interface HeroSlide {
  id: string;
  image: string;
  alt: string;
  kickerEn: string;
  kickerId: string;
  titleBeforeEn: string;
  titleGoldEn: string;
  titleBeforeId: string;
  titleGoldId: string;
  descEn: string;
  descId: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'map',
    image: '/images/origin-kintamani.jpg',
    alt: 'Kintamani Bali smallholder coffee highland terraces under agroforestry shade',
    kickerEn: '01 · SMALLHOLDER MAPPING · HS 0901 COFFEE',
    kickerId: '01 · PEMETAAN PETANI · KOPI HS 0901',
    titleBeforeEn: 'Every Origin Has A Story. ',
    titleGoldEn: 'Make It EU-Traceable.',
    titleBeforeId: 'Setiap Asal Punya Cerita. ',
    titleGoldId: 'Siap Telusur untuk Pasar UE.',
    descEn:
      'Map village coffee and cocoa plots on phone GPS with farmer consent — protecting smallholder livelihoods at Rp 0 farmer fee.',
    descId:
      'Petakan kebun kopi dan kakao petani lewat GPS ponsel dengan persetujuan UU PDP — Rp 0 biaya bagi petani.',
  },
  {
    id: 'screen',
    image: '/images/origin-luwu.jpg',
    alt: 'Smallholder agroforestry cocoa pods in Luwu, South Sulawesi',
    kickerEn: '02 · SATELLITE SCREENING · HS 1801 COCOA',
    kickerId: '02 · PEMINDAIAN SATELIT · KAKAO HS 1801',
    titleBeforeEn: 'Catch Post-2020 Clearing. ',
    titleGoldEn: 'Block Risky Lots Automatically.',
    titleBeforeId: 'Deteksi Pembukaan Pasca-2020. ',
    titleGoldId: 'Blokir Lot Berisiko Otomatis.',
    descEn:
      'Every plot is checked against Hansen tree-cover loss, 2020 baseline canopy, protected areas, and 900 kg/ha yield caps.',
    descId:
      'Setiap lahan diperiksa terhadap kehilangan hutan Hansen, tutupan 2020, kawasan lindung, dan batas panen 900 kg/ha.',
  },
  {
    id: 'export',
    image: '/images/hero-coffee-cocoa.jpg',
    alt: 'Indonesian coffee beans and cocoa pods prepared for traceable EU export',
    kickerEn: '03 · EU BORDER READY · GEOJSON & QR PASSPORT',
    kickerId: '03 · SIAP EKSPOR UE · GEOJSON & PASPOR QR',
    titleBeforeEn: 'From Cooperative Weighing to ',
    titleGoldEn: 'EU-Ready Buyer Passports.',
    titleBeforeId: 'Dari Timbangan Koperasi hingga ',
    titleGoldId: 'Paspor Pembeli Siap Audit UE.',
    descEn:
      'Export EU TRACES-shaped GeoJSON files and tamper-evident QR lot passports with named open-dataset citations.',
    descId:
      'Ekspor berkas GeoJSON berformat EU TRACES serta paspor lot QR anti-ubah lengkap dengan rujukan dataset terbuka.',
  },
];

interface FlowStep {
  num: string;
  nodeTitleEn: string;
  nodeTitleId: string;
  nodeSubEn: string;
  nodeSubId: string;
  headingEn: string;
  headingId: string;
  bodyEn: string;
  bodyId: string;
  bulletsEn: [string, string];
  bulletsId: [string, string];
  ctaLabelEn: string;
  ctaLabelId: string;
  ctaHref: string;
  previewTag: string;
  previewTitleEn: string;
  previewTitleId: string;
  previewStat: string;
  previewNoteEn: string;
  previewNoteId: string;
}

const FLOW_STEPS: FlowStep[] = [
  {
    num: '01',
    nodeTitleEn: 'Farmer & GPS',
    nodeTitleId: 'Petani & GPS',
    nodeSubEn: 'Boundary + consent',
    nodeSubId: 'Batas + izin data',
    headingEn: 'Capture exact farm polygons in the field',
    headingId: 'Rekam batas poligon kebun langsung di lapangan',
    bodyEn:
      'Field mappers trace boundaries on mobile GPS or paste 6-decimal coordinates with mandatory UU PDP farmer consent and a Farmer QR ID card.',
    bodyId:
      'Pemeta merekam batas kebun lewat GPS ponsel atau koordinat 6 desimal lengkap dengan persetujuan UU PDP dan kartu QR petani.',
    bulletsEn: [
      'Works on standard Android phones with Rp 0 fee to farmers',
      'Keeps farmer names & phone numbers private behind cooperative RLS',
    ],
    bulletsId: [
      'Berjalan di ponsel Android standar dengan biaya Rp 0 bagi petani',
      'Data pribadi petani terlindungi; paspor publik hanya menampilkan kode ID',
    ],
    ctaLabelEn: 'Try Role Workspace →',
    ctaLabelId: 'Coba Ruang Kerja →',
    ctaHref: '/login',
    previewTag: 'STEP 01 · CAPTURE',
    previewTitleEn: 'Point <=4 ha · Polygon >4 ha',
    previewTitleId: 'Titik <=4 ha · Poligon >4 ha',
    previewStat: '6-Decimal WGS84',
    previewNoteEn: 'Equal-area hectares computed server-side before screening.',
    previewNoteId: 'Luas hektar dihitung di server dalam proyeksi equal-area.',
  },
  {
    num: '02',
    nodeTitleEn: 'Satellite Screen',
    nodeTitleId: 'Pindai Satelit',
    nodeSubEn: 'Rules R1–R5 check',
    nodeSubId: 'Cek Aturan R1–R5',
    headingEn: 'Deterministic rules check every plot after 31 Dec 2020',
    headingId: 'Aturan deterministik memeriksa setiap lahan pasca-31 Des 2020',
    bodyEn:
      'Global Forest Watch Hansen loss, 2020 canopy cover, WDPA/state forest overlap, integrated alerts, and Gemini field-photo confirmation produce one clear verdict.',
    bodyId:
      'Kehilangan hutan Hansen, tutupan kanopi 2020, kawasan lindung/hutan negara, peringatan satelit, & foto lapangan menghasilkan status jelas.',
    bulletsEn: [
      'Missing or failed data sources always stay in Review — never pass',
      'Every check cites exact dataset, version, and check date',
    ],
    bulletsId: [
      'Sumber data yang gagal tidak pernah dianggap lolos — tetap di antrean tinjauan',
      'Setiap hasil menyebut nama dataset, versi, dan tanggal pemeriksaan',
    ],
    ctaLabelEn: 'Explore Satellite Map →',
    ctaLabelId: 'Buka Peta Satelit →',
    ctaHref: '/explore',
    previewTag: 'STEP 02 · SCREEN',
    previewTitleEn: 'R1–R5 Rule Engine',
    previewTitleId: 'Mesin Aturan R1–R5',
    previewStat: '5 Checks',
    previewNoteEn: 'Rule 1 post-2020 clearing cannot be manually overridden.',
    previewNoteId: 'Aturan 1 pembukaan pasca-2020 tidak dapat dilewati manual.',
  },
  {
    num: '03',
    nodeTitleEn: 'Collection & Lot',
    nodeTitleId: 'Kumpul & Lot',
    nodeSubEn: 'Yield cap & auto-block',
    nodeSubId: 'Batas panen & blokir',
    headingEn: 'Keep clean beans separate from unverified farms',
    headingId: 'Pisahkan panen bersih dari lahan bermasalah sejak timbang desa',
    bodyEn:
      'Collection points scan the Farmer QR card, enforce a 900 kg/ha annual yield cap against bean laundering, and block export lots if any single plot is not Ready.',
    bodyId:
      'Titik kumpul memindai QR petani, memeriksa batas hasil 900 kg/ha agar bebas pencampuran, dan memblokir ekspor jika ada 1 lahan bermasalah.',
    bulletsEn: [
      'Stops "bean mixing" before coffee or cocoa reaches port',
      'HTTP 409 hard lock refuses export files containing blocked plots',
    ],
    bulletsId: [
      'Mencegah pencampuran biji sebelum kontainer menuju pelabuhan',
      'Sistem mengunci keras ekspor berkas jika ada lahan berstatus Diblokir',
    ],
    ctaLabelEn: 'Inspect Rules & ROI →',
    ctaLabelId: 'Lihat Aturan & ROI →',
    ctaHref: '/how',
    previewTag: 'STEP 03 · YIELD & LOCK',
    previewTitleEn: 'Anti-Mixing Guardrail',
    previewTitleId: 'Penjaga Batas Panen',
    previewStat: '900 kg/ha Max',
    previewNoteEn: 'One blocked plot blocks the whole lot until removed.',
    previewNoteId: 'Satu lahan terblokir otomatis menghentikan seluruh lot.',
  },
  {
    num: '04',
    nodeTitleEn: 'EU QR Passport',
    nodeTitleId: 'Paspor QR UE',
    nodeSubEn: 'GeoJSON + buyer proof',
    nodeSubId: 'GeoJSON + bukti pembeli',
    headingEn: 'Deliver EU-shaped files and a scannable buyer passport',
    headingId: 'Kirim berkas GeoJSON UE dan paspor QR siap periksa pembeli',
    bodyEn:
      'Generate EU-ready GeoJSON polygons, printable due-diligence evidence packs, and a public QR lot passport carrying a SHA-256 integrity hash.',
    bodyId:
      'Hasilkan berkas GeoJSON sesuai format UE, pak bukti cetak PDF, dan paspor lot QR publik lengkap dengan hash SHA-256 anti-ubah.',
    bulletsEn: [
      'Buyers verify plot status & datasets without exposing farmer PII',
      'EU importers drop exported GeoJSON straight into EU TRACES DDS',
    ],
    bulletsId: [
      'Pembeli memverifikasi status lahan tanpa membuka identitas pribadi petani',
      'Importir UE dapat mengunggah GeoJSON langsung ke sistem EU TRACES DDS',
    ],
    ctaLabelEn: 'View Sample Passport →',
    ctaLabelId: 'Lihat Contoh Paspor →',
    ctaHref: '/passport/LOT-KINTAMANI-01',
    previewTag: 'STEP 04 · EXPORT',
    previewTitleEn: 'TRACES-Ready Output',
    previewTitleId: 'Keluaran Siap TRACES',
    previewStat: 'SHA-256 Verified',
    previewNoteEn: 'Zero hidden fees or opaque percentages for buyer audits.',
    previewNoteId: 'Transparan tanpa skor persentase tersembunyi untuk audit pembeli.',
  },
];

const SWITCHER_PLOT_IDS = ['C-01', 'K-01', 'R01'] as const;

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
  const [slideIdx, setSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  const switcherPlots = SWITCHER_PLOT_IDS.map((id) => plots.find((p) => p.id === id)).filter(
    (p): p is RealPlot => Boolean(p),
  );
  const availablePlots = switcherPlots.length > 0 ? switcherPlots : plots.slice(0, 3);
  const [selectedPlotId, setSelectedPlotId] = useState<string>(availablePlots[0]?.id ?? '');

  useEffect(() => {
    if (heroPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroPaused]);

  const currentSlide = HERO_SLIDES[slideIdx] ?? HERO_SLIDES[0];
  const currentStep = FLOW_STEPS[activeStepIdx] ?? FLOW_STEPS[0];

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

  const selectedPlot =
    availablePlots.find((p) => p.id === selectedPlotId) ?? availablePlots[0] ?? null;
  const selectedScreen = selectedPlot ? screensByPlotId[selectedPlot.id] : undefined;
  const selectedPres = selectedScreen ? getStatusPresentation(selectedScreen) : null;

  const goPrevSlide = () => {
    setHeroPaused(true);
    setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };
  const goNextSlide = () => {
    setHeroPaused(true);
    setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  return (
    <div className={styles.page}>
      {/* SLIM ANNOUNCEMENT STRIP */}
      <div className={styles.announcementBar}>
        <div className={styles.announcementInner}>
          <span>
            {lang === 'id'
              ? 'Batas EUDR: 30 Des 2026 (Usaha Besar/Menengah) · 30 Jun 2027 (Petani Kecil) · Rp 0 Biaya Petani'
              : 'EUDR Deadline: 30 Dec 2026 (Large & Medium) · 30 Jun 2027 (Smallholders) · Rp 0 Farmer Fee'}
          </span>
          <Link href="/how" className={styles.announcementLink}>
            {lang === 'id' ? 'Baca aturan EUDR →' : 'Read EUDR rules →'}
          </Link>
        </div>
      </div>

      {/* BAND 1: FULL-BLEED PHOTO HERO WITH INTERACTIVE 3-SLIDE CAROUSEL */}
      <section
        className={styles.heroCarousel}
        aria-label="JejakLahan Overview Carousel"
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
      >
        <div className={styles.heroSlidesBg} aria-hidden="true">
          {HERO_SLIDES.map((s, idx) => (
            <Image
              key={s.id}
              src={s.image}
              alt={s.alt}
              fill
              priority={idx === 0}
              sizes="100vw"
              className={`${styles.heroBgImg} ${idx === slideIdx ? styles.heroBgImgActive : ''}`}
            />
          ))}
          <div className={styles.heroScrim} />
        </div>

        <button
          type="button"
          onClick={goPrevSlide}
          className={`${styles.heroArrow} ${styles.heroArrowLeft}`}
          aria-label="Previous slide"
        >
          &#8249;
        </button>

        <div className={styles.heroContentWrap}>
          <div className={styles.heroGlassCard}>
            <span className={styles.heroSlideKicker}>
              {lang === 'id' ? currentSlide.kickerId : currentSlide.kickerEn}
            </span>

            <h1 className={styles.heroTitle}>
              {lang === 'id' ? currentSlide.titleBeforeId : currentSlide.titleBeforeEn}
              <span className={styles.heroTitleGold}>
                {lang === 'id' ? currentSlide.titleGoldId : currentSlide.titleGoldEn}
              </span>
            </h1>

            <p className={styles.heroDesc}>
              {lang === 'id' ? currentSlide.descId : currentSlide.descEn}
            </p>

            <div className={styles.heroActions}>
              <Link href="/login" className={styles.heroPrimaryCta}>
                {lang === 'id' ? 'Buka Ruang Kerja Demo →' : 'Open Demo Workspace →'}
              </Link>
              <Link href="/passport/LOT-KINTAMANI-01" className={styles.heroOutlineCta}>
                {lang === 'id' ? 'Lihat Contoh Paspor' : 'View Sample Passport'}
              </Link>
            </div>

            <div className={styles.heroDotsRow} role="tablist" aria-label="Hero slides">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === slideIdx}
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => {
                    setHeroPaused(true);
                    setSlideIdx(idx);
                  }}
                  className={`${styles.heroDot} ${idx === slideIdx ? styles.heroDotActive : ''}`}
                />
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={goNextSlide}
          className={`${styles.heroArrow} ${styles.heroArrowRight}`}
          aria-label="Next slide"
        >
          &#8250;
        </button>
      </section>

      {/* BAND 2: THREE BIG NUMBERS (ESPRESSO-TO-GOLD BAND) */}
      <section className={styles.impactBand}>
        <div className={styles.bandInner}>
          <div className={styles.impactHead}>
            <span className={styles.impactEyebrow}>
              {lang === 'id' ? 'MENGAPA SEKARANG · KONTEKS PASAR UE' : 'WHY NOW · THREE BIG NUMBERS'}
            </span>
            <h2 className={styles.impactHeading}>
              {lang === 'id'
                ? 'Eropa adalah pasar utama, tetapi mayoritas kebun belum terpetakan'
                : 'Europe is the market, and most smallholder farms lack origin proof'}
            </h2>
          </div>

          <div className={styles.impactGrid}>
            <div className={styles.impactCard}>
              <strong>30% Coffee · 18% Cocoa</strong>
              <span>
                {lang === 'id'
                  ? 'Porsi ekspor kopi & kakao Indonesia yang menuju pasar Uni Eropa dan wajib patuh EUDR.'
                  : 'Share of Indonesian coffee & cocoa exports reliant on European Union buyers.'}
              </span>
            </div>
            <div className={styles.impactCard}>
              <strong>2.6M Smallholders</strong>
              <span>
                {lang === 'id'
                  ? 'Petani kecil menanam komoditas EUDR dan membutuhkan pemetaan batas lahan GPS.'
                  : 'Smallholders grow EUDR-covered crops across Indonesia and need mapped farm plots.'}
              </span>
            </div>
            <div className={styles.impactCard}>
              <strong>0.84M / 12.6M ha</strong>
              <span>
                {lang === 'id'
                  ? 'Luas lahan petani yang baru terdaftar di STDB nasional (basis bukti legalitas kebun).'
                  : 'Smallholder hectares currently registered in Indonesia’s national STDB crop registry.'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 3: INTERACTIVE "FROM FARM TO EU BORDER" FLOW (WHITE BAND) */}
      <section className={styles.whiteBand}>
        <div className={styles.bandInner}>
          <div className={styles.bandHead}>
            <div>
              <p className={styles.eyebrow}>
                {lang === 'id' ? 'ARSITEKTUR KETELUSURAN' : 'FROM FARM TO EU BORDER'}
              </p>
              <h2 className={styles.bandTitle}>
                {lang === 'id'
                  ? 'Pilih tahap untuk melihat cara kerja JejakLahan'
                  : 'Click any stage to inspect the workflow'}
              </h2>
            </div>
            <span className={styles.bandHint}>
              {lang === 'id' ? '4 tahap interaktif · klik untuk detail' : 'Interactive 4-step flow'}
            </span>
          </div>

          <div className={styles.flowNodesBar} role="tablist" aria-label="Traceability stages">
            {FLOW_STEPS.map((step, idx) => {
              const isActive = idx === activeStepIdx;
              return (
                <button
                  key={step.num}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveStepIdx(idx)}
                  className={`${styles.flowNodeBtn} ${isActive ? styles.flowNodeActive : ''}`}
                >
                  <span className={styles.flowNodeNum}>{step.num}</span>
                  <span className={styles.flowNodeText}>
                    <strong>{lang === 'id' ? step.nodeTitleId : step.nodeTitleEn}</strong>
                    <small>{lang === 'id' ? step.nodeSubId : step.nodeSubEn}</small>
                  </span>
                </button>
              );
            })}
          </div>

          <div className={styles.flowDetailPanel}>
            <div className={styles.flowDetailCopy}>
              <h3>{lang === 'id' ? currentStep.headingId : currentStep.headingEn}</h3>
              <p>{lang === 'id' ? currentStep.bodyId : currentStep.bodyEn}</p>
              <ul className={styles.flowBullets}>
                {(lang === 'id' ? currentStep.bulletsId : currentStep.bulletsEn).map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              <Link href={currentStep.ctaHref} className={styles.flowCta}>
                {lang === 'id' ? currentStep.ctaLabelId : currentStep.ctaLabelEn}
              </Link>
            </div>

            <div className={styles.flowPreviewBox}>
              <span className={styles.flowPreviewTag}>{currentStep.previewTag}</span>
              <div className={styles.flowPreviewStat}>{currentStep.previewStat}</div>
              <div className={styles.flowPreviewTitle}>
                {lang === 'id' ? currentStep.previewTitleId : currentStep.previewTitleEn}
              </div>
              <p className={styles.flowPreviewNote}>
                {lang === 'id' ? currentStep.previewNoteId : currentStep.previewNoteEn}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 4: INTERACTIVE COMMODITY & LIVE PLOT SWITCHER (CREAM BAND) */}
      <section className={styles.creamBand}>
        <div className={styles.bandInner}>
          <div className={styles.bandHead}>
            <div>
              <p className={styles.eyebrow}>
                {lang === 'id' ? 'DUA KOMODITAS UTAMA · DATA SUPABASE LANGSUNG' : 'LIVE SCREENING SNAPSHOT'}
              </p>
              <h2 className={styles.bandTitle}>
                {lang === 'id'
                  ? 'Periksa status kopi & kakao secara langsung'
                  : 'Compare live coffee & cocoa plot verdicts'}
              </h2>
            </div>
            <div className={styles.liveCountersPill}>
              {readyCount} {t('statusReady')} &middot; {reviewCount} Review &middot; {blockedCount}{' '}
              {t('statusBlocked')}
            </div>
          </div>

          <div className={styles.originsShowcaseGrid}>
            <div className={styles.originsLeftCol}>
              <div className={styles.commodityTiles}>
                <div className={styles.commodityTile}>
                  <div className={styles.commodityImgWrap}>
                    <Image
                      src="/images/origin-kintamani.jpg"
                      alt="Kintamani highland Arabica coffee plot"
                      fill
                      sizes="(max-width: 960px) 100vw, 280px"
                      className={styles.commodityImg}
                    />
                  </div>
                  <div className={styles.commodityMeta}>
                    <span className={styles.commodityHs}>HS 0901 · COFFEE</span>
                    <strong>Kintamani &amp; Temanggung</strong>
                  </div>
                </div>

                <div className={styles.commodityTile}>
                  <div className={styles.commodityImgWrap}>
                    <Image
                      src="/images/origin-luwu.jpg"
                      alt="Luwu South Sulawesi smallholder cocoa agroforestry"
                      fill
                      sizes="(max-width: 960px) 100vw, 280px"
                      className={styles.commodityImg}
                    />
                  </div>
                  <div className={styles.commodityMeta}>
                    <span className={styles.commodityHs}>HS 1801 · COCOA</span>
                    <strong>Luwu, South Sulawesi</strong>
                  </div>
                </div>
              </div>

              <div className={styles.plotSelectorList} role="tablist" aria-label="Sample plots">
                {availablePlots.map((plot) => {
                  const s = screensByPlotId[plot.id];
                  const style = s ? getStatusStyle(s.status) : null;
                  const active = selectedPlot?.id === plot.id;
                  return (
                    <button
                      key={plot.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedPlotId(plot.id)}
                      className={`${styles.plotSwitchBtn} ${active ? styles.plotSwitchBtnActive : ''}`}
                    >
                      <div className={styles.plotSwitchLeft}>
                        <span className={styles.plotIdBadge}>{plot.id}</span>
                        {plot.isExample ? (
                          <span className={styles.sampleTag}>Sample plot</span>
                        ) : (
                          <span className={styles.realTag}>Real plot</span>
                        )}
                        <div>
                          <div className={styles.plotSwitchName}>{plot.name}</div>
                          <div className={styles.plotSwitchMeta}>
                            {plot.region} &middot; {plot.areaHa.toFixed(2)} ha
                          </div>
                        </div>
                      </div>
                      {s && style && (
                        <span
                          className={styles.statusPill}
                          style={{
                            color: style.colorHex,
                            backgroundColor: style.bgHex,
                            borderColor: style.borderHex,
                          }}
                        >
                          {style.symbol} {getStatusLabelByLang(s.status, lang)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedPlot && selectedScreen && selectedPres && (
              <div className={styles.inspectorCard}>
                <div className={styles.inspectorTop}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span className={styles.inspectorPlotCode}>{selectedPlot.id}</span>
                    {selectedPlot.isExample ? (
                      <span className={styles.sampleTag}>Sample plot &middot; Sample data</span>
                    ) : (
                      <span className={styles.realTag}>Real satellite benchmark</span>
                    )}
                  </div>
                  <span
                    className={styles.statusPill}
                    style={{
                      color: selectedPres.colorHex,
                      backgroundColor: selectedPres.bgHex,
                      borderColor: selectedPres.borderHex,
                    }}
                  >
                    {selectedPres.symbol} {getStatusLabelByLang(selectedScreen.status, lang)}
                  </span>
                </div>

                <h3 className={styles.inspectorTitle}>{selectedPlot.name}</h3>
                <p className={styles.inspectorMeta}>
                  {selectedPlot.cooperativeName} &middot; {selectedPlot.region} &middot;{' '}
                  {selectedPlot.areaHa.toFixed(2)} ha
                </p>

                <div
                  className={styles.inspectorVerdictBox}
                  style={{
                    color: selectedPres.colorHex,
                    backgroundColor: selectedPres.bgHex,
                    borderColor: selectedPres.borderHex,
                  }}
                >
                  {selectedPres.plainGloss}
                </div>

                <div className={styles.inspectorFoot}>
                  <span>
                    {selectedPres.hitsFormatted.length} rule checks &middot; Checked{' '}
                    {formatCheckDate(selectedScreen.checkedAt)}
                  </span>
                  <Link
                    href={`/explore?plot=${encodeURIComponent(selectedPlot.id)}`}
                    className={styles.inspectorLink}
                  >
                    {lang === 'id' ? 'Periksa di Peta Satelit →' : 'Inspect on Satellite Map →'}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* BAND 5: REAL SATELLITE PROOF (WARM COCOA BAND) */}
      <section className={styles.cocoaBand}>
        <div className={styles.bandInner}>
          <div className={styles.cocoaHead}>
            <span className={styles.cocoaEyebrow}>
              {lang === 'id' ? 'BUKTI SATELIT LAMPUNG BARAT' : 'REAL SATELLITE PROOF · 2021 VS 2025'}
            </span>
            <h2 className={styles.cocoaTitle}>{t('proofHeading')}</h2>
            <p className={styles.cocoaSub}>{t('proofSub')}</p>
          </div>
          <BeforeAfterSlider />
        </div>
      </section>

      {/* BAND 6: LIVE PUBLIC EXPORT PASSPORTS + COMPACT FOOTER (WHITE BAND) */}
      <section className={styles.whiteBand}>
        <div className={styles.bandInner}>
          <div className={styles.bandHead}>
            <div>
              <p className={styles.eyebrow}>
                {lang === 'id' ? 'PASPOR EKSPOR PUBLIK' : 'TRY LIVE EXPORT PASSPORTS'}
              </p>
              <h2 className={styles.bandTitle}>
                {lang === 'id'
                  ? 'Bandingkan lot siap ekspor & lot yang diblokir otomatis'
                  : 'Inspect live ready & auto-blocked export lots'}
              </h2>
            </div>
            <Link href="/how" className={styles.secondaryCta}>
              {lang === 'id'
                ? 'Aturan EUDR, ROI & Akad Syariah →'
                : 'Read EUDR Rules, ROI & Sharia Akad →'}
            </Link>
          </div>

          <div className={styles.lotCardsGrid}>
            {lots.map((lot) => {
              const allReady =
                lot.plotIds.length > 0 &&
                lot.plotIds.every((pid) => {
                  const sc = screensByPlotId[pid];
                  return sc ? isStatusReady(sc.status) : false;
                });

              return (
                <Link
                  key={lot.id}
                  href={`/passport/${encodeURIComponent(lot.id)}`}
                  className={styles.lotPreviewCard}
                >
                  <div className={styles.lotPreviewTop}>
                    <span className={styles.lotIdTag}>{lot.id}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      {lot.isExample && <span className={styles.sampleTag}>Sample data</span>}
                      <span className={styles.hsBadge}>HS {lot.hsCode}</span>
                    </div>
                  </div>
                  <h3>{lot.name}</h3>
                  <p className={styles.lotMeta}>
                    {lot.buyerLabel} &middot; {lot.plotIds.length} plots
                  </p>
                  <div className={styles.lotCardBottom}>
                    <span
                      className={
                        allReady ? styles.lotStatusReadyPill : styles.lotStatusBlockedPill
                      }
                    >
                      {allReady
                        ? lang === 'id'
                          ? '✓ Siap Ekspor'
                          : '✓ Ready to Export'
                        : lang === 'id'
                          ? '× Diblokir Otomatis'
                          : '× Export Blocked'}
                    </span>
                    <span className={styles.cardLink}>Open QR &rarr;</span>
                  </div>
                </Link>
              );
            })}
          </div>

          <footer className={styles.footerCredits}>
            <div>
              <strong>
                Team TerraTrace &middot; Fakultas Teknologi Industri, Universitas Islam Indonesia (UII)
              </strong>
              <p>Maya Zeyad Ahmed Qasimi &middot; Abdullah Al-Hamidi &middot; Aisha Azamat</p>
            </div>
            <div className={styles.sdgBadges}>
              <span>SDG 8 &middot; Decent Work</span>
              <span>SDG 12 &middot; Responsible Production</span>
              <span>SDG 15 &middot; Life on Land</span>
            </div>
          </footer>
        </div>
      </section>
    </div>
  );
}
