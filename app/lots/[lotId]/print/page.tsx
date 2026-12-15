import Link from 'next/link';
import PrintCertificateButton from '@/components/PrintCertificateButton';
import { formatCheckDate, getStatusPresentation } from '@/lib/format/status';
import { evaluateLot } from '@/lib/lots';
import { computeLotFingerprint, buildPassportEvidence } from '@/lib/fingerprint';
import { getEnvStatus } from '@/lib/env';
import { loadAnyLotAndDataForExportOrPassport } from '@/lib/supabase/store';
import styles from './print.module.css';

export const dynamic = 'force-dynamic';

export default async function LotPrintPackPage({
  params,
}: {
  params: Promise<{ lotId: string }>;
}) {
  const { lotId } = await params;
  const { lot, plots, screens, deliveries, farmerIdByPlotId } =
    await loadAnyLotAndDataForExportOrPassport(lotId);

  if (!lot) {
    return (
      <div className={styles.page}>
        <h1>Due Diligence Pack Not Found</h1>
        <Link href="/lots">&larr; Back to Lots</Link>
      </div>
    );
  }

  const env = getEnvStatus();
  const evaluation = evaluateLot(lot, screens);
  const evidence = buildPassportEvidence(lot, evaluation.status, screens, env.appUrl);
  const hash = evidence ? computeLotFingerprint(evidence) : 'N/A';
  const totalKg = deliveries.reduce((s, d) => s + d.kg, 0);
  const plotMap = new Map(plots.map((p) => [p.id, p]));

  return (
    <div className={styles.page}>
      <div className={`${styles.topBar} no-print`}>
        <Link href="/lots" className={styles.backLink}>
          &larr; Back to Shipments &amp; Lots
        </Link>
        <PrintCertificateButton />
      </div>

      <article className={styles.pack}>
        <header className={styles.packHeader}>
          <div>
            <p className={styles.eyebrow}>EUDR DUE DILIGENCE EVIDENCE PACK (EXPORT SUMMARY)</p>
            <h1>
              {lot.id} &mdash; {lot.name}
            </h1>
          </div>
          <span
            className={
              evaluation.status === 'READY' ? styles.readyBadge : styles.blockedBadge
            }
          >
            {evaluation.status}
          </span>
        </header>

        <section className={styles.metaGrid}>
          <div>
            <span>Operator / Exporter</span>
            <strong>{lot.exporterName ?? 'PT Nusantara Origin Exports'}</strong>
          </div>
          <div>
            <span>EU Importer / Buyer</span>
            <strong>{lot.buyerLabel}</strong>
          </div>
          <div>
            <span>Commodity &amp; HS Code</span>
            <strong>
              {lot.crop === 'cocoa' ? 'Cocoa Beans (HS 1801)' : 'Coffee Beans (HS 0901)'}
            </strong>
          </div>
          <div>
            <span>Cooperative / BUMDes</span>
            <strong>{lot.cooperativeName ?? 'Partner Cooperative'}</strong>
          </div>
          <div>
            <span>Traced Delivery Total</span>
            <strong>{totalKg.toLocaleString('en-US')} kg</strong>
          </div>
          <div>
            <span>Sharia Fairness Terms</span>
            <strong>{lot.shariaAkad ?? 'Akad Wakalah & Ijarah (Rp 0 Farmer Fee)'}</strong>
          </div>
        </section>

        <section className={styles.hashBox}>
          <span>Tamper-Evident SHA-256 Record Fingerprint</span>
          <code>{hash}</code>
        </section>

        <section className={styles.tableSection}>
          <h2>Plot-by-Plot Screening Evidence ({lot.plotIds.length} Plots)</h2>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Plot ID</th>
                <th>Farmer ID</th>
                <th>Area (ha)</th>
                <th>Verdict</th>
                <th>Dataset Citations &amp; Check Date</th>
              </tr>
            </thead>
            <tbody>
              {lot.plotIds.map((pid) => {
                const plot = plotMap.get(pid);
                const screen = screens[pid];
                const pres = screen ? getStatusPresentation(screen) : null;
                return (
                  <tr key={pid}>
                    <td className={styles.mono}>{pid}</td>
                    <td className={styles.mono}>{farmerIdByPlotId[pid] ?? 'F-PSEUDO'}</td>
                    <td>{plot ? plot.areaHa.toFixed(2) : '—'}</td>
                    <td>{pres ? `${pres.symbol} ${pres.displayLabel}` : 'Unscreened'}</td>
                    <td>
                      <div>{pres?.sentence ?? 'Missing screening record.'}</div>
                      {screen && (
                        <small>Checked {formatCheckDate(screen.checkedAt)}</small>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <footer className={styles.footer}>
          <strong>Declaration &amp; Legal Scope:</strong> This Evidence Pack summarizes open satellite
          checks (Hansen/UMD GLAD v1.13, 2000 Canopy v1.6, GFW Integrated Alerts, WDPA) and
          cooperative 900 kg/ha yield-cap records. Farmer personal names and phone numbers are withheld
          under UU PDP. The EU buyer remains responsible for filing the official Due Diligence Statement
          (DDS) in EU TRACES.
        </footer>
      </article>
    </div>
  );
}
