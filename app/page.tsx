import Link from 'next/link';
import { getEnvStatus } from '@/lib/env';
import { loadExpectedScreens, loadLots, loadPlots } from '@/lib/fixtures';
import { formatCheckDate, getStatusPresentation } from '@/lib/format/status';
import { evaluateLot } from '@/lib/lots';
import type { Lot, ScreenResult } from '@/lib/rules/types';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const env = getEnvStatus();
  const plots = loadPlots();
  const expectedScreens = loadExpectedScreens();
  const lots = loadLots();

  const screensByPlotId: Record<string, ScreenResult> = expectedScreens;
  const overviewLot: Lot = {
    id: 'ALL-PLOTS',
    name: 'All fixture plots',
    buyerLabel: 'Overview',
    plotIds: plots.map((plot) => plot.id),
    mock: true,
  };
  const counts = evaluateLot(overviewLot, screensByPlotId);
  const lotEvaluations = lots.map((lot) => evaluateLot(lot, screensByPlotId));

  const sampleGreen = plots
    .map((p) => screensByPlotId[p.id])
    .find((s) => s && s.hits.length === 0);
  const sampleYellow = plots
    .map((p) => screensByPlotId[p.id])
    .find((s) => s && s.hits.some((h) => h.rule === 'R3'));
  const sampleRed = plots
    .map((p) => screensByPlotId[p.id])
    .find((s) => s && s.hits.some((h) => h.rule === 'R1'));

  const greenStyle = sampleGreen ? getStatusPresentation(sampleGreen) : null;
  const yellowStyle = sampleYellow ? getStatusPresentation(sampleYellow) : null;
  const redStyle = sampleRed ? getStatusPresentation(sampleRed) : null;

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroHeader}>
          <h1 className={styles.title}>JejakLahan</h1>
          <div className={styles.badgeRow}>
            <span className={styles.metaBadge}>demo data</span>
            <span className={styles.metaBadge}>mode: {env.mode}</span>
          </div>
        </div>
        <p className={styles.lead}>
          Smallholder coffee EUDR screening and lot-level evidence workspace for Lampung Barat
          (demo data). Computed across {counts.plotCount} plots:{' '}
          <strong>
            {counts.greenCount} screened, {counts.yellowCount} review required, {counts.redCount}{' '}
            blocked
          </strong>
          .
        </p>
        <p className={styles.boundaryNote}>
          Scope boundary: the EU importer files the Due Diligence Statement (DDS). JejakLahan
          prepares the plot-level screening evidence, yield-cap checks, and EU-shaped geometry
          export, and never submits to the EU Information System.
        </p>
      </section>

      <section aria-label="Headline screening counts" className={styles.headlineGrid}>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{counts.plotCount}</span>
          <span className={styles.statLabel}>Total plots (demo data)</span>
        </div>
        <div
          className={styles.statCard}
          style={
            greenStyle
              ? {
                  borderColor: greenStyle.borderHex,
                  backgroundColor: greenStyle.bgHex,
                  color: greenStyle.colorHex,
                }
              : undefined
          }
        >
          <span className={styles.statValue}>{counts.greenCount}</span>
          <span className={styles.statLabel}>
            {greenStyle ? greenStyle.badgeLabel : 'Screened'}
          </span>
        </div>
        <div
          className={styles.statCard}
          style={
            yellowStyle
              ? {
                  borderColor: yellowStyle.borderHex,
                  backgroundColor: yellowStyle.bgHex,
                  color: yellowStyle.colorHex,
                }
              : undefined
          }
        >
          <span className={styles.statValue}>{counts.yellowCount}</span>
          <span className={styles.statLabel}>
            {yellowStyle ? yellowStyle.badgeLabel : 'Review required'}
          </span>
        </div>
        <div
          className={styles.statCard}
          style={
            redStyle
              ? {
                  borderColor: redStyle.borderHex,
                  backgroundColor: redStyle.bgHex,
                  color: redStyle.colorHex,
                }
              : undefined
          }
        >
          <span className={styles.statValue}>{counts.redCount}</span>
          <span className={styles.statLabel}>
            {redStyle ? redStyle.badgeLabel : 'Blocked'}
          </span>
        </div>
      </section>

      <section aria-label="Five-minute judge path">
        <h2 className={styles.sectionHeading}>5-minute judge walkthrough</h2>
        <div className={styles.pathGrid}>
          <Link href="/passport/LOT-DEMO-A" className={styles.pathCard}>
            <div>
              <span className={styles.pathStep}>STEP 1 · QR &amp; PASSPORT</span>
              <h3 className={styles.pathTitle}>Lot Passport (LOT-DEMO-A)</h3>
              <p className={styles.pathDesc}>
                Public lot-level evidence, check dates, named sources, SHA-256 fingerprint, and
                scannable QR code without exposing farmer coordinates.
              </p>
            </div>
            <span className={styles.pathAction}>Open passport &rarr;</span>
          </Link>

          <Link href="/map" className={styles.pathCard}>
            <div>
              <span className={styles.pathStep}>STEP 2 · SATELLITE MAP</span>
              <h3 className={styles.pathTitle}>Map, Rules &amp; Draw Plot</h3>
              <p className={styles.pathDesc}>
                Inspect all {counts.plotCount} plots on Esri World Imagery, check P003 (R1) and P002
                (R3/R4), re-screen live, draw a 3-corner plot, or test a field photo.
              </p>
            </div>
            <span className={styles.pathAction}>Open map &rarr;</span>
          </Link>

          <Link href="/lots" className={styles.pathCard}>
            <div>
              <span className={styles.pathStep}>STEP 3 · LOTS &amp; EXPORT</span>
              <h3 className={styles.pathTitle}>Lots, Yield Cap &amp; EU File</h3>
              <p className={styles.pathDesc}>
                {lotEvaluations.map((item) => `${item.lot.id}: ${item.status}`).join(' · ')}. Test
                P005 yield-cap refusal and export EU-shaped GeoJSON.
              </p>
            </div>
            <span className={styles.pathAction}>Open lots &rarr;</span>
          </Link>

          <Link href="/assist" className={styles.pathCard}>
            <div>
              <span className={styles.pathStep}>STEP 4 · COMPLIANCE ASSIST</span>
              <h3 className={styles.pathTitle}>Verified Q&amp;A Assistant</h3>
              <p className={styles.pathDesc}>
                Ask prepared or custom questions backed strictly by screening records with a
                deterministic number check.
              </p>
            </div>
            <span className={styles.pathAction}>Open assist &rarr;</span>
          </Link>
        </div>
      </section>

      <section className={styles.tableSection} aria-label="Screened plots overview">
        <div className={styles.tableHeaderRow}>
          <h2 className={styles.sectionHeading}>All {counts.plotCount} fixture plots</h2>
          <p className={styles.tableCaption}>
            demo data &middot; Every status is shown as a full sentence naming the reason, source,
            and check date.
          </p>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Plot</th>
                <th>Farm</th>
                <th>Area (ha)</th>
                <th>Status</th>
                <th>Evidence sentence</th>
                <th>Checked</th>
                <th>Inspect</th>
              </tr>
            </thead>
            <tbody>
              {plots.map((plot) => {
                const screen = screensByPlotId[plot.id];
                const presentation = screen ? getStatusPresentation(screen) : null;
                return (
                  <tr key={plot.id}>
                    <td>
                      <div className={styles.plotId}>{plot.id}</div>
                      <div className={styles.plotSub}>{plot.name}</div>
                    </td>
                    <td>{plot.farmName}</td>
                    <td>{plot.areaHa.toFixed(2)} ha</td>
                    <td>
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
                      ) : (
                        <span className={styles.metaBadge}>Unscreened</span>
                      )}
                    </td>
                    <td>
                      <p className={styles.sentence}>
                        {presentation
                          ? presentation.sentence
                          : 'Plot screening record is missing; screening required.'}
                      </p>
                    </td>
                    <td>{screen ? formatCheckDate(screen.checkedAt) : '—'}</td>
                    <td>
                      <Link href={`/map?plot=${encodeURIComponent(plot.id)}`} className={styles.mapLink}>
                        Inspect
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
