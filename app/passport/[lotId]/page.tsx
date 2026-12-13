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
              <span>{evaluation.status}</span>
            </span>
            <span className={styles.metaBadge}>demo data</span>
            <span className={styles.metaBadge}>{fingerprint.flagLabel}</span>
          </div>

          <h1 className={styles.title}>{evidence.lotId}</h1>
          <p className={styles.subtitle}>{evidence.lotName}</p>
        </header>

        <section className={styles.summarySplit} aria-label="Lot summary and QR verification">
          <dl className={styles.kvList}>
            <div className={styles.kvRow}>
              <dt>Buyer</dt>
              <dd>{evidence.buyerLabel}</dd>
            </div>
            <div className={styles.kvRow}>
              <dt>Screening mode</dt>
              <dd className={styles.mono}>{env.mode}</dd>
            </div>
            <div className={styles.kvRow}>
              <dt>Plots in lot</dt>
              <dd>
                {evaluation.plotCount} total ({evaluation.greenCount} screened,{' '}
                {evaluation.yellowCount} review required, {evaluation.redCount} blocked)
              </dd>
            </div>
            <div className={styles.kvRow}>
              <dt>SHA-256 ({fingerprint.flagLabel})</dt>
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
          <h2 className={styles.sectionTitle}>Per-plot screening evidence</h2>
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
                        <span>{presentation.badgeLabel}</span>
                      </span>
                    ) : null}
                  </div>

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
                      Buyer plot inspection &rarr;
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <footer className={styles.privacyFooter}>
          <strong>Privacy &amp; EUDR scope (Indonesia PDP law):</strong> This public certificate
          publishes lot-level screening sentences only. Farmer boundary polygon coordinates are
          personal data and are omitted here; authorized buyers can inspect plot geometry via the
          buyer link on each row. The EU importer files the Due Diligence Statement (DDS);
          JejakLahan never submits to the EU Information System.
        </footer>
      </article>
    </div>
  );
}
