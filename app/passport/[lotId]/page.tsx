import Link from 'next/link';
import PrintCertificateButton from '@/components/PrintCertificateButton';
import { getEnvStatus } from '@/lib/env';
import {
  buildPassportEvidence,
  compareLotFingerprint,
  computeLotFingerprint,
  resolvePassportNotFound,
} from '@/lib/fingerprint';
import { formatCheckDate, getStatusPresentation } from '@/lib/format/status';
import { evaluateLot } from '@/lib/lots';
import { generateQrSvg } from '@/lib/qr';
import { loadAnyLotAndDataForExportOrPassport } from '@/lib/supabase/store';
import styles from './passport.module.css';

export const dynamic = 'force-dynamic';

interface PassportPageProps {
  params: Promise<{ lotId: string }>;
}

export default async function PassportPage({ params }: PassportPageProps) {
  const { lotId } = await params;
  const { lot, screens, deliveries, farmerIdByPlotId } =
    await loadAnyLotAndDataForExportOrPassport(lotId);

  if (!lot) {
    const notFound = resolvePassportNotFound();
    return (
      <div className={styles.page}>
        <section className={styles.notFoundCard}>
          <h1 className={styles.notFoundTitle}>{notFound.message}</h1>
          <p className={styles.notFoundText}>
            No lot passport exists for &ldquo;{lotId}&rdquo;. Check the lot ID on the QR label or
            return to the overview.
          </p>
          <Link href="/" className={styles.notFoundLink}>
            Return to overview
          </Link>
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

  const baselineHash = computeLotFingerprint(evidence);
  const fingerprint = compareLotFingerprint(evidence, baselineHash);
  const isReady = evaluation.status === 'READY';
  const totalKg = deliveries.reduce((sum, d) => sum + d.kg, 0);

  let qrSvg = '';
  try {
    qrSvg = generateQrSvg(evidence.passportUrl, { size: 156, margin: 2 });
  } catch {
    qrSvg = generateQrSvg(`/passport/${encodeURIComponent(lot.id)}`, { size: 156, margin: 2 });
  }

  return (
    <div className={styles.page}>
      <article className={styles.certificate}>
        <header className={styles.certTop}>
          <div className={styles.topActions}>
            <div className={styles.topTags}>
              <span className={isReady ? styles.lotStateReady : styles.lotStateBlocked}>
                <span aria-hidden="true">{isReady ? '✓' : '×'}</span>
                <span>{isReady ? 'Ready to export' : 'Blocked'}</span>
              </span>
              <span className={styles.metaBadge}>
                {lot.isExample ? 'Sample data' : 'Live Supabase Record'}
              </span>
              <span className={styles.metaBadge}>
                {lot.crop === 'cocoa' ? 'Cocoa · HS 1801' : 'Coffee · HS 0901'}
              </span>
              <span className={styles.metaBadge}>
                {fingerprint.flagLabel === 'unchanged'
                  ? 'SHA-256 unchanged'
                  : fingerprint.flagLabel}
              </span>
            </div>

            <PrintCertificateButton />
          </div>

          <h1 className={styles.title}>{evidence.lotId}</h1>
          <p className={styles.subtitle}>{evidence.lotName}</p>
          <p className={styles.introCopy}>
            This public lot passport summarizes EUDR satellite due-diligence evidence for{' '}
            <strong>{lot.exporterName ?? 'Example Exporter'}</strong> via{' '}
            <strong>{lot.cooperativeName ?? 'Example Cooperative'}</strong>.{' '}
            {isReady
              ? 'Every plot in this lot has passed post-2020 screening and is ready for EU buyer verification.'
              : 'Export is automatically blocked because one or more linked plots triggered a risk rule or review.'}
          </p>
        </header>

        <section className={styles.summarySplit} aria-label="Lot summary and QR verification">
          <dl className={styles.kvList}>
            <div className={styles.kvRow}>
              <dt>EU Buyer</dt>
              <dd>{evidence.buyerLabel}</dd>
            </div>
            <div className={styles.kvRow}>
              <dt>Traced Volume</dt>
              <dd className={styles.mono}>{totalKg.toLocaleString('en-US')} kg</dd>
            </div>
            <div className={styles.kvRow}>
              <dt>Plots in shipment</dt>
              <dd>
                {evaluation.plotCount} plots: {evaluation.greenCount} ready, {evaluation.yellowCount}{' '}
                in review, {evaluation.redCount} blocked
              </dd>
            </div>
            <div className={styles.kvRow}>
              <dt>Fairness &amp; Sharia Akad</dt>
              <dd>{lot.shariaAkad ?? 'Akad Wakalah & Ijarah (Rp 0 Farmer Fee)'}</dd>
            </div>
            <div className={styles.kvRow}>
              <dt>Tamper-Evident SHA-256</dt>
              <dd className={styles.fingerprintHash}>{fingerprint.hash}</dd>
            </div>
          </dl>

          <aside className={styles.qrBox} aria-label="Lot passport QR code">
            <div
              className={styles.qrSvg}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <span className={styles.qrCaption}>{evidence.passportUrl}</span>
          </aside>
        </section>

        <section className={styles.evidenceSection} aria-label="Lot-level plot evidence">
          <h2 className={styles.sectionTitle}>Per-plot verification (UU PDP pseudonymised)</h2>
          <ul className={styles.plotRows}>
            {evidence.plots.map((plotEvidence) => {
              const screen = screens[plotEvidence.plotId];
              const presentation = screen ? getStatusPresentation(screen) : null;
              const farmerCode = farmerIdByPlotId[plotEvidence.plotId] ?? 'F-PSEUDO';

              const isSamplePlot =
                /^(?:[CK]-\d+|P00[1-8])$/i.test(plotEvidence.plotId) ||
                lot.id.startsWith('LOT-DEMO');

              return (
                <li key={plotEvidence.plotId} className={styles.plotRow}>
                  <div className={styles.plotRowHeader}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                      <span className={styles.plotId}>{plotEvidence.plotId}</span>
                      <span className={styles.farmerCodeChip}>Farmer ID: {farmerCode}</span>
                      {isSamplePlot && <span className={styles.sampleChip}>Sample plot</span>}
                    </div>
                    {presentation ? (
                      <span
                        className={styles.statusBadge}
                        style={{
                          color: presentation.colorHex,
                          backgroundColor: presentation.bgHex,
                          borderColor: presentation.borderHex,
                        }}
                      >
                        <span aria-hidden="true">{presentation.symbol}</span>
                        <span>{presentation.displayLabel}</span>
                      </span>
                    ) : null}
                  </div>

                  {presentation ? (
                    <p className={styles.glossLine}>{presentation.plainGloss}</p>
                  ) : null}
                  <p className={styles.sentence}>{plotEvidence.sentence}</p>

                  <div className={styles.plotFooter}>
                    <span className={styles.sourcesLine}>
                      {plotEvidence.sources.join(', ')} &middot; Checked{' '}
                      {formatCheckDate(plotEvidence.checkedAt)}
                    </span>
                    <Link
                      href={`/explore?plot=${encodeURIComponent(plotEvidence.plotId)}`}
                      className={styles.buyerLink}
                    >
                      Buyer map inspection &rarr;
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <footer className={styles.privacyFooter}>
          <strong>UU PDP &amp; Sharia Fairness Disclosure:</strong> Personal farmer names and phone
          numbers are stripped from this public passport under Indonesia&rsquo;s Personal Data
          Protection Law (UU PDP); only pseudonymous Farmer IDs and polygon checks appear here. Farmers
          pay Rp 0 across the entire compliance lifecycle. The EU importer submits the Due Diligence
          Statement (DDS); JejakLahan prepares verifiable evidence and GeoJSON files.
        </footer>
      </article>
    </div>
  );
}
