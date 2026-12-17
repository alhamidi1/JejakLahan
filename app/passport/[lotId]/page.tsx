import Link from 'next/link';
import PassportActions from '@/components/PassportActions';
import PrintCertificateButton from '@/components/PrintCertificateButton';
import { getEnvStatus } from '@/lib/env';
import {
  buildPassportEvidence,
  computeLotFingerprint,
  resolvePassportNotFound,
} from '@/lib/fingerprint';
import {
  formatCheckDate,
  getStatusLabelByLang,
  getStatusPresentation,
  isStatusReady,
  isStatusReview,
} from '@/lib/format/status';
import { getServerLang } from '@/lib/i18n/server';
import { evaluateLot } from '@/lib/lots';
import { generateQrSvg } from '@/lib/qr';
import { loadAnyLotAndDataForExportOrPassport } from '@/lib/supabase/store';
import styles from './passport.module.css';

export const dynamic = 'force-dynamic';

const DEMO_LOT_TABS = [
  { id: 'LOT-KINTAMANI-01', labelEn: 'Coffee · Ready', labelId: 'Kopi · Siap', sub: 'LOT-KINTAMANI-01' },
  { id: 'LOT-LUWU-COCOA-01', labelEn: 'Cocoa · Ready', labelId: 'Kakao · Siap', sub: 'LOT-LUWU-COCOA-01' },
  { id: 'LOT-LAMPUNG-BLOCKED', labelEn: 'Lampung · Blocked', labelId: 'Lampung · Diblokir', sub: 'LOT-LAMPUNG-BLOCKED' },
] as const;

interface PassportPageProps {
  params: Promise<{ lotId: string }>;
}

export default async function PassportPage({ params }: PassportPageProps) {
  const [{ lotId }, lang, loaded] = await Promise.all([
    params,
    getServerLang(),
    params.then(({ lotId: id }) => loadAnyLotAndDataForExportOrPassport(id)),
  ]);
  const isId = lang === 'id';
  const { lot, plots, screens, deliveries, farmerIdByPlotId } = loaded;

  if (!lot) {
    const notFound = resolvePassportNotFound();
    return (
      <div className={styles.page}>
        <section className={styles.notFoundCard}>
          <h1 className={styles.notFoundTitle}>
            {isId ? 'Paspor lot tidak ditemukan' : notFound.message}
          </h1>
          <p className={styles.notFoundText}>
            {isId
              ? `Tidak ada paspor lot untuk “${lotId}”. Periksa ID lot pada label QR atau buka contoh paspor di bawah.`
              : `No lot passport exists for “${lotId}”. Check the lot ID on the QR label or switch to a sample passport below.`}
          </p>
          <div className={styles.notFoundLinks}>
            <Link href="/passport/LOT-KINTAMANI-01" className={styles.notFoundLink}>
              {isId ? 'Buka Contoh Paspor Kopi →' : 'Open Sample Coffee Passport →'}
            </Link>
            <Link href="/" className={styles.notFoundLink}>
              {isId ? 'Kembali ke beranda' : 'Return to overview'}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const env = getEnvStatus();
  const evaluation = evaluateLot(lot, screens);
  const evidence = buildPassportEvidence(lot, evaluation.status, screens, env.appUrl);

  if (!evidence) {
    const notFound = resolvePassportNotFound();
    return (
      <div className={styles.page}>
        <section className={styles.notFoundCard}>
          <h1 className={styles.notFoundTitle}>{notFound.message}</h1>
        </section>
      </div>
    );
  }

  const evidenceHash = computeLotFingerprint(evidence);
  const isReady = evaluation.status === 'READY';
  const totalKg = deliveries.reduce((sum, d) => sum + d.kg, 0);

  const plotById = new Map(plots.map((p) => [p.id, p]));
  const kgByPlotId = new Map<string, number>();
  for (const d of deliveries) {
    kgByPlotId.set(d.plotId, (kgByPlotId.get(d.plotId) ?? 0) + d.kg);
  }
  const totalAreaHa = lot.plotIds.reduce((sum, pid) => sum + (plotById.get(pid)?.areaHa ?? 0), 0);

  let qrSvg = '';
  try {
    qrSvg = generateQrSvg(evidence.passportUrl, { size: 152, margin: 2 });
  } catch {
    qrSvg = generateQrSvg(`/passport/${encodeURIComponent(lot.id)}`, { size: 152, margin: 2 });
  }

  return (
    <div className={styles.page}>
      <nav
        className={`${styles.lotSwitcher} no-print`}
        aria-label={isId ? 'Pilih contoh lot ekspor' : 'Switch sample export lot'}
      >
        <span className={styles.switcherLabel}>
          {isId ? 'Periksa paspor lot:' : 'Inspect lot passport:'}
        </span>
        <div className={styles.switcherTabs}>
          {DEMO_LOT_TABS.map((tab) => {
            const active = tab.id === lot.id;
            return (
              <Link
                key={tab.id}
                href={`/passport/${encodeURIComponent(tab.id)}`}
                className={`${styles.switcherTab} ${active ? styles.switcherTabActive : ''}`}
              >
                <span>{isId ? tab.labelId : tab.labelEn}</span>
                <span className={styles.switcherCode}>{tab.sub}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <article className={styles.certificate}>
        <header className={styles.certMasthead}>
          <div className={styles.mastheadTop}>
            <span className={styles.mastheadEyebrow}>
              {isId
                ? 'PASPOR PRODUK DIGITAL EUDR · INDONESIA'
                : 'EUDR DIGITAL PRODUCT PASSPORT · INDONESIA'}
            </span>
            <div className={styles.topTags}>
              <span className={isReady ? styles.lotStateReady : styles.lotStateBlocked}>
                <span aria-hidden="true">{isReady ? '✓' : '×'}</span>
                <span>
                  {isReady
                    ? isId
                      ? 'Siap Ekspor UE'
                      : 'Ready for EU Export'
                    : isId
                      ? 'Diblokir — Tidak Dapat Diekspor'
                      : 'Blocked — Cannot Export'}
                </span>
              </span>
              <span className={styles.mastheadBadge}>
                {lot.crop === 'cocoa'
                  ? isId
                    ? 'Kakao · HS 1801'
                    : 'Cocoa · HS 1801'
                  : isId
                    ? 'Kopi · HS 0901'
                    : 'Coffee · HS 0901'}
              </span>
              <span className={styles.mastheadBadge}>
                {lot.isExample
                  ? isId
                    ? 'Data contoh'
                    : 'Sample data'
                  : isId
                    ? 'Data Supabase Langsung'
                    : 'Live Supabase Record'}
              </span>
            </div>
          </div>

          <h1 className={styles.title}>{evidence.lotId}</h1>
          <p className={styles.subtitle}>{evidence.lotName}</p>
          <p className={styles.introCopy}>
            {isId ? 'Catatan uji tuntas satelit disiapkan untuk ' : 'Satellite due-diligence record prepared for '}
            <strong>{lot.exporterName ?? 'Example Exporter'}</strong>{' '}
            {isId ? 'melalui ' : 'via '}
            <strong>{lot.cooperativeName ?? 'Example Cooperative'}</strong>.{' '}
            {isReady
              ? isId
                ? 'Setiap lahan dalam lot ini lolos pemeriksaan hutan pasca-2020 dan memenuhi syarat untuk pengajuan Uji Tuntas EU TRACES.'
                : 'Every plot in this lot passed post-2020 forest screening and is eligible for EU TRACES Due Diligence submission.'
              : isId
                ? 'Kunci ekspor otomatis aktif: satu atau lebih lahan gagal dalam pemeriksaan atau membutuhkan bukti tambahan.'
                : 'Automatic export lock active: one or more plots failed screening or require unresolved evidence.'}
          </p>
        </header>

        <div className={`${styles.toolbar} no-print`}>
          <PassportActions
            lotId={evidence.lotId}
            isReady={isReady}
            passportUrl={evidence.passportUrl}
            hash={evidenceHash}
            blockingIds={evaluation.blockingPlots.map((b) => b.plotId)}
          />
          <PrintCertificateButton />
        </div>

        {!isReady && evaluation.blockingPlots.length > 0 ? (
          <section
            className={styles.blockedBanner}
            role="alert"
            aria-label={isId ? 'Alasan pemblokiran' : 'Blocking reason'}
          >
            <strong>{isId ? 'Ekspor Pengiriman Diblokir' : 'Shipment Export Blocked'}</strong>
            <ul className={styles.blockingList}>
              {evaluation.blockingPlots.map((bp) => {
                const screen = screens[bp.plotId];
                const pres = screen ? getStatusPresentation(screen) : null;
                return (
                  <li key={bp.plotId}>
                    <strong className={styles.mono}>{bp.plotId}</strong>:{' '}
                    {isId
                      ? 'Terdeteksi kehilangan tutupan hutan pasca-2020 atau item tinjauan terbuka.'
                      : pres?.plainGloss ?? bp.reason}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section className={styles.kpiStrip} aria-label={isId ? 'Ringkasan pengiriman' : 'Shipment totals'}>
          <div className={styles.kpiCell}>
            <span className={styles.kpiLabel}>{isId ? 'Volume Terlacak' : 'Traced Volume'}</span>
            <strong className={styles.kpiValue}>{totalKg.toLocaleString('en-US')} kg</strong>
          </div>
          <div className={styles.kpiCell}>
            <span className={styles.kpiLabel}>{isId ? 'Luas Terpetakan' : 'Mapped Area'}</span>
            <strong className={styles.kpiValue}>{totalAreaHa.toFixed(2)} ha</strong>
          </div>
          <div className={styles.kpiCell}>
            <span className={styles.kpiLabel}>{isId ? 'Lahan Dipindai' : 'Plots Screened'}</span>
            <strong className={styles.kpiValue}>
              {evaluation.greenCount}/{evaluation.plotCount} {isId ? 'Siap' : 'Ready'}
            </strong>
          </div>
          <div className={styles.kpiCell}>
            <span className={styles.kpiLabel}>{isId ? 'Biaya Petani' : 'Farmer Fee'}</span>
            <strong className={styles.kpiValue}>Rp 0</strong>
          </div>
        </section>

        <section className={styles.summarySplit} aria-label={isId ? 'Metadata lot dan verifikasi QR' : 'Lot metadata and QR verification'}>
          <dl className={styles.kvList}>
            <div className={styles.kvRow}>
              <dt>{isId ? 'Pembeli UE' : 'EU Buyer'}</dt>
              <dd>{evidence.buyerLabel}</dd>
            </div>
            <div className={styles.kvRow}>
              <dt>{isId ? 'Eksportir & Koperasi' : 'Exporter & Coop'}</dt>
              <dd>
                {lot.exporterName ?? 'Example Exporter'} &middot;{' '}
                {lot.cooperativeName ?? 'Example Cooperative'}
              </dd>
            </div>
            <div className={styles.kvRow}>
              <dt>{isId ? 'Ringkasan Skrining' : 'Screening Summary'}</dt>
              <dd>
                {isId
                  ? `${evaluation.plotCount} lahan (${evaluation.greenCount} siap, ${evaluation.yellowCount} tinjauan, ${evaluation.redCount} diblokir)`
                  : `${evaluation.plotCount} plots (${evaluation.greenCount} ready, ${evaluation.yellowCount} in review, ${evaluation.redCount} blocked)`}
              </dd>
            </div>
            <div className={styles.kvRow}>
              <dt>{isId ? 'Ketentuan Akad Syariah' : 'Sharia Akad Terms'}</dt>
              <dd>{lot.shariaAkad ?? 'Akad Wakalah & Ijarah (Rp 0 Farmer Fee)'}</dd>
            </div>
            <div className={styles.kvRow}>
              <dt>{isId ? 'Hash Bukti SHA-256' : 'Evidence SHA-256'}</dt>
              <dd className={styles.fingerprintHash}>{evidenceHash}</dd>
            </div>
          </dl>

          <aside className={styles.qrBox} aria-label={isId ? 'Kode QR paspor lot' : 'Lot passport QR code'}>
            <div className={styles.qrSvg} dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <span className={styles.qrCaption}>
              {isId ? 'Pindai untuk cek status langsung' : 'Scan to verify live status'}
            </span>
          </aside>
        </section>

        <section className={styles.evidenceSection} aria-label={isId ? 'Bukti per lahan' : 'Lot-level plot evidence'}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              {isId
                ? 'Verifikasi per lahan (dipseudonimkan sesuai UU PDP)'
                : 'Per-plot verification (UU PDP pseudonymised)'}
            </h2>
            <span className={styles.sectionHint}>
              {isId
                ? 'Koordinat disembunyikan di paspor publik · klik lahan untuk cek di peta satelit'
                : 'Coordinates excluded from public passport · click a plot to inspect on satellite'}
            </span>
          </div>

          <ul className={styles.plotRows}>
            {evidence.plots.map((plotEvidence) => {
              const screen = screens[plotEvidence.plotId];
              const presentation = screen ? getStatusPresentation(screen) : null;
              const farmerCode = farmerIdByPlotId[plotEvidence.plotId] ?? 'F-PSEUDO';
              const plotMeta = plotById.get(plotEvidence.plotId);
              const deliveredKg = kgByPlotId.get(plotEvidence.plotId) ?? 0;

              const isSamplePlot =
                /^(?:[CK]-\d+|P00[1-8])$/i.test(plotEvidence.plotId) ||
                lot.id.startsWith('LOT-DEMO');

              return (
                <li key={plotEvidence.plotId} className={styles.plotRow}>
                  <div className={styles.plotRowHeader}>
                    <div className={styles.plotTitleGroup}>
                      <span className={styles.plotId}>{plotEvidence.plotId}</span>
                      {plotMeta?.name ? (
                        <span className={styles.plotName}>{plotMeta.name}</span>
                      ) : null}
                      <span className={styles.farmerCodeChip}>
                        {isId ? 'ID Petani:' : 'Farmer ID:'} {farmerCode}
                      </span>
                      {isSamplePlot ? (
                        <span className={styles.sampleChip}>
                          {isId ? 'Lahan contoh' : 'Sample plot'}
                        </span>
                      ) : (
                        <span className={styles.groundTruthChip}>
                          {isId ? 'Lahan acuan nyata' : 'Ground-truth plot'}
                        </span>
                      )}
                    </div>
                    {presentation && screen ? (
                      <span
                        className={styles.statusBadge}
                        style={{
                          color: presentation.colorHex,
                          backgroundColor: presentation.bgHex,
                          borderColor: presentation.borderHex,
                        }}
                      >
                        <span aria-hidden="true">{presentation.symbol}</span>
                        <span>{getStatusLabelByLang(screen.status, lang)}</span>
                      </span>
                    ) : null}
                  </div>

                  <div className={styles.plotMetaRow}>
                    {plotMeta ? (
                      <span>
                        {isId ? 'Luas:' : 'Area:'} {plotMeta.areaHa.toFixed(2)} ha
                      </span>
                    ) : null}
                    {deliveredKg > 0 ? (
                      <span>
                        {isId ? 'Terkirim:' : 'Delivered:'} {deliveredKg.toLocaleString('en-US')} kg
                      </span>
                    ) : null}
                    <span>
                      {isId ? 'Dicek:' : 'Checked:'} {formatCheckDate(plotEvidence.checkedAt)}
                    </span>
                  </div>

                  <p className={styles.glossLine}>
                    {isId && screen
                      ? isStatusReady(screen.status)
                        ? 'Lolos pemeriksaan satelit pasca-2020 dan siap masuk ekspor UE.'
                        : isStatusReview(screen.status)
                          ? 'Perlu dokumen tambahan atau foto lapangan untuk konfirmasi kelayakan EUDR.'
                          : 'Diblokir oleh aturan kepatuhan satelit EUDR.'
                      : presentation
                        ? presentation.plainGloss
                        : plotEvidence.sentence}
                  </p>

                  <div className={styles.plotFooter}>
                    <details className={styles.techDetails}>
                      <summary className={styles.techSummary}>
                        {isId ? 'Dataset teknis & catatan audit' : 'Technical datasets & audit note'}
                      </summary>
                      <div className={styles.techBody}>
                        <p className={styles.sentence}>{plotEvidence.sentence}</p>
                        <p className={styles.sourcesLine}>
                          {isId ? 'Dataset:' : 'Datasets:'} {plotEvidence.sources.join(', ')}
                        </p>
                      </div>
                    </details>

                    <Link
                      href={`/explore?plot=${encodeURIComponent(plotEvidence.plotId)}`}
                      className={styles.buyerLink}
                    >
                      {isId ? 'Inspeksi peta pembeli →' : 'Buyer map inspection →'}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <footer className={styles.privacyFooter}>
          {isId ? (
            <>
              <strong>Keterbukaan UU PDP &amp; Keadilan Syariah:</strong> Nama pribadi petani, nomor
              telepon, dan koordinat GPS mentah tidak ditampilkan pada paspor publik ini sesuai
              Undang-Undang Perlindungan Data Pribadi (UU PDP); hanya ID Petani anonim dan status
              pemeriksaan satelit yang tampil di sini. Petani membayar Rp 0 di seluruh proses
              kepatuhan. Importir UE mengajukan Due Diligence Statement (DDS); JejakLahan menyiapkan
              bukti terverifikasi dan berkas GeoJSON.
            </>
          ) : (
            <>
              <strong>UU PDP &amp; Sharia Fairness Disclosure:</strong> Personal farmer names, phone
              numbers, and raw GPS coordinates are omitted from this public passport under
              Indonesia&rsquo;s Personal Data Protection Law (UU PDP); only pseudonymous Farmer IDs and
              satellite screening verdicts appear here. Farmers pay Rp 0 across the entire compliance
              lifecycle. The EU importer submits the Due Diligence Statement (DDS); JejakLahan prepares
              verifiable evidence and GeoJSON files.
            </>
          )}
        </footer>
      </article>
    </div>
  );
}
