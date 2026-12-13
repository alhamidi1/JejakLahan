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
      <section className={styles.notFoundCard}>
        <h1 className={styles.notFoundTitle}>{notFound.message}</h1>
        <p className={styles.notFoundText}>
          No lot passport exists for &ldquo;{lotId}&rdquo;. Check the lot ID on the QR label or
          return to the dashboard.
        </p>
        <Link href="/">Return to overview</Link>
      </section>
    );
  }

  const env = getEnvStatus();
  const screens: Record<string, ScreenResult> = loadExpectedScreens();
  const evaluation = evaluateLot(lot, screens);
  const evidence = buildPassportEvidence(lot, evaluation.status, screens, env.appUrl);

  if (!evidence) {
    const notFound = resolvePassportNotFound();
    return (
      <section className={styles.notFoundCard}>
        <h1 className={styles.notFoundTitle}>{notFound.message}</h1>
      </section>
    );
  }

  const baselineHash = computeLotFingerprint(evidence);
  const fingerprint = compareLotFingerprint(evidence, baselineHash);

  let qrSvg = '';
  try {
    qrSvg = generateQrSvg(evidence.passportUrl, { size: 176, margin: 3 });
  } catch {
    qrSvg = generateQrSvg(`/passport/${encodeURIComponent(lot.id)}`, { size: 176, margin: 3 });
  }

  return (
    <div className={styles.page}>
      <section className={styles.headerCard}>
        <div className={styles.headerInfo}>
          <div className={styles.topBadges}>
            <span
              className={
                evaluation.status === 'READY' ? styles.lotStateReady : styles.lotStateBlocked
              }
            >
              {evaluation.status}
            </span>
            <span className={styles.metaBadge}>demo data</span>
            <span className={styles.metaBadge}>mode: {env.mode}</span>
            <span className={styles.metaBadge}>{fingerprint.flagLabel}</span>
          </div>

          <h1 className={styles.title}>Lot Passport: {evidence.lotId}</h1>
          <p className={styles.subtitle}>{evidence.lotName}</p>

          <div className={styles.metaGrid}>
            <div className={styles.metaItem}>
              <span className={styles.metaLabel}>Buyer</span>
              <span className={styles.metaValue}>{evidence.buyerLabel}</span>
            </div>
            <div className={styles.metaItem}>
              <span className={styles.metaLabel}>Plots in lot</span>
              <span className={styles.metaValue}>
                {evaluation.plotCount} total ({evaluation.greenCount} screened,{' '}
                {evaluation.yellowCount} review required, {evaluation.redCount} blocked)
              </span>
            </div>
            <div className={styles.metaItem}>
              <span className={styles.metaLabel}>SHA-256 fingerprint ({fingerprint.flagLabel})</span>
              <span className={styles.fingerprintHash}>{fingerprint.hash}</span>
            </div>
          </div>
        </div>

        <aside className={styles.qrBox} aria-label="Lot passport QR code">
          <div
            className={styles.qrSvg}
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <span className={styles.qrCaption}>{evidence.passportUrl}</span>
        </aside>
      </section>

      <p className={styles.privacyNote}>
        <strong>Privacy &amp; EUDR scope (Indonesia PDP law):</strong> This public passport shows
        lot-level screening evidence only. Farmer boundary polygon coordinates are personal data and
        are omitted here; authorized buyers can inspect plot geometry via the buyer link on each
        plot row. The EU importer files the Due Diligence Statement (DDS); JejakLahan prepares
        plot-level evidence and never submits to the EU Information System.
      </p>

      <section className={styles.evidenceSection} aria-label="Lot-level plot evidence">
        <h2 className={styles.sectionTitle}>Per-plot screening evidence</h2>
        <div className={styles.plotList}>
          {evidence.plots.map((plotEvidence) => {
            const screen = screens[plotEvidence.plotId];
            const presentation = screen ? getStatusPresentation(screen) : null;

            return (
              <article key={plotEvidence.plotId} className={styles.plotCard}>
                <div className={styles.plotCardHeader}>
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
                      {presentation.badgeLabel}
                    </span>
                  ) : null}
                </div>

                <p className={styles.sentence}>{plotEvidence.sentence}</p>

                <div className={styles.plotFooter}>
                  <span className={styles.sourcesLine}>
                    Sources: {plotEvidence.sources.join(', ')} &middot; Checked{' '}
                    {formatCheckDate(plotEvidence.checkedAt)}
                  </span>
                  <Link
                    href={`/map?plot=${encodeURIComponent(plotEvidence.plotId)}`}
                    className={styles.buyerLink}
                  >
                    Buyer plot inspection &rarr;
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
