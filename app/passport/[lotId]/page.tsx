import Link from 'next/link';
import { getEnvStatus } from '@/lib/env';
import {
  buildPassportEvidence,
  compareLotFingerprint,
  computeLotFingerprint,
  resolvePassportNotFound,
} from '@/lib/fingerprint';
import { getLotById, loadExpectedScreens } from '@/lib/fixtures';
import { formatCheckDate, getStatusPresentation } from '@/lib/format/status';
import { evaluateLot } from '@/lib/lots';
import { generateQrSvg } from '@/lib/qr';
import type { ScreenResult } from '@/lib/rules/types';
import styles from './passport.module.css';

export const dynamic = 'force-dynamic';

interface PassportPageProps {
  params: Promise<{ lotId: string }>;
}

export default async function PassportPage({ params }: PassportPageProps) {
  const { lotId } = await params;
  const lot = getLotById(lotId);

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
  const screens: Record<string, ScreenResult> = loadExpectedScreens();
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
          <div className={styles.topTags}>
            <span className={isReady ? styles.lotStateReady : styles.lotStateBlocked}>
              <span aria-hidden="true">{isReady ? '✓' : '×'}</span>
              <span>{isReady ? 'Ready to export' : 'Blocked'}</span>
            </span>
            <span className={styles.metaBadge}>Demo data</span>
            <span className={styles.metaBadge}>
              {fingerprint.flagLabel === 'unchanged'
                ? 'unchanged since the last check'
                : fingerprint.flagLabel}
            </span>
          </div>

          <h1 className={styles.title}>{evidence.lotId}</h1>
          <p className={styles.subtitle}>{evidence.lotName}</p>
          <p className={styles.introCopy}>
            This is the evidence page for one coffee shipment. It shows that{' '}
            {isReady
              ? 'every plot in the shipment is ready'
              : 'at least one plot in this shipment is blocked'}{' '}
            under the EU Deforestation Regulation (EUDR), which applies from 30 December 2026.{' '}
            {isReady ? 'Send this link to your EU buyer.' : 'Resolve the blocked plot before exporting.'}
          </p>
        </header>

        <section className={styles.summarySplit} aria-label="Lot summary and QR verification">
          <dl className={styles.kvList}>
            <div className={styles.kvRow}>
              <dt>Buyer</dt>
              <dd>{evidence.buyerLabel}</dd>
            </div>
            <div className={styles.kvRow}>
              <dt>Results from</dt>
              <dd className={styles.mono}>
                {env.mode === 'cached' ? 'saved demo data, not a live check' : env.mode}
              </dd>
            </div>
            <div className={styles.kvRow}>
              <dt>Plots in this shipment</dt>
              <dd>
                {evaluation.plotCount} plots: {evaluation.greenCount} ready, {evaluation.yellowCount}{' '}
                need a document or a field check, {evaluation.redCount} blocked
              </dd>
            </div>
            <div className={styles.kvRow}>
              <dt>
                File fingerprint (
                {fingerprint.flagLabel === 'unchanged'
                  ? 'unchanged since the last check'
                  : fingerprint.flagLabel}
                )
              </dt>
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
          <h2 className={styles.sectionTitle}>Result for each plot</h2>
          <ul className={styles.plotRows}>
            {evidence.plots.map((plotEvidence) => {
              const screen = screens[plotEvidence.plotId];
              const presentation = screen ? getStatusPresentation(screen) : null;

              return (
                <li key={plotEvidence.plotId} className={styles.plotRow}>
                  <div className={styles.plotRowHeader}>
                    <span className={styles.plotId}>{plotEvidence.plotId}</span>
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
                      href={`/map?plot=${encodeURIComponent(plotEvidence.plotId)}`}
                      className={styles.buyerLink}
                    >
                      See the plot on the map &rarr;
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <footer className={styles.privacyFooter}>
          <strong>Privacy and EUDR scope (Indonesia&rsquo;s data protection law):</strong> This page
          shows the results for the whole shipment only. Farmer boundary maps count as personal
          data under Indonesia&rsquo;s data protection law, so they are not printed here. The link
          on each row opens the plot on the public map, so treat it as a convenience, not as access
          control: anyone with the link can see the plot outline. The EU buyer files the Due
          Diligence Statement (DDS). JejakLahan never submits anything to the EU system.
        </footer>
      </article>
    </div>
  );
}
