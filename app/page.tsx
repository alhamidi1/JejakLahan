import Link from 'next/link';
import PlotLedger, { type PlotLedgerRow, type StatusTileItem } from '@/components/PlotLedger';
import { loadExpectedScreens, loadLots, loadPlots } from '@/lib/fixtures';
import { formatCheckDate, getStatusPresentation } from '@/lib/format/status';
import { evaluateLot } from '@/lib/lots';
import type { Lot, ScreenResult } from '@/lib/rules/types';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export default function HomePage() {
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

  const tiles: StatusTileItem[] = [
    {
      badgeLabel: greenStyle?.displayLabel ?? 'Ready',
      symbol: greenStyle?.symbol ?? '✓',
      count: counts.greenCount,
      colorHex: greenStyle?.colorHex ?? '#155434',
      bgHex: greenStyle?.bgHex ?? '#e6f3ec',
      borderHex: greenStyle?.borderHex ?? '#9ac9b0',
      caption: 'No forest loss found after 2020',
    },
    {
      badgeLabel: yellowStyle?.displayLabel ?? 'Needs a document or a field check',
      symbol: yellowStyle?.symbol ?? '!',
      count: counts.yellowCount,
      colorHex: yellowStyle?.colorHex ?? '#7a4b0b',
      bgHex: yellowStyle?.bgHex ?? '#fbf2dc',
      borderHex: yellowStyle?.borderHex ?? '#e4c17a',
      caption: 'One document or one field visit is missing',
    },
    {
      badgeLabel: redStyle?.displayLabel ?? 'Blocked',
      symbol: redStyle?.symbol ?? '×',
      count: counts.redCount,
      colorHex: redStyle?.colorHex ?? '#8d2420',
      bgHex: redStyle?.bgHex ?? '#fae8e6',
      borderHex: redStyle?.borderHex ?? '#e4a49f',
      caption: 'Forest loss found after 2020',
    },
  ];

  const ledgerRows: PlotLedgerRow[] = plots.map((plot) => {
    const screen = screensByPlotId[plot.id];
    const presentation = screen ? getStatusPresentation(screen) : null;
    return {
      id: plot.id,
      name: plot.name,
      farmName: plot.farmName,
      areaHa: plot.areaHa,
      checkedAtFormatted: screen ? formatCheckDate(screen.checkedAt) : '—',
      badgeLabel: presentation?.displayLabel ?? 'Needs a document or a field check',
      symbol: presentation?.symbol ?? '!',
      colorHex: presentation?.colorHex ?? '#7a4b0b',
      bgHex: presentation?.bgHex ?? '#fbf2dc',
      borderHex: presentation?.borderHex ?? '#e4c17a',
      plainGloss:
        presentation?.plainGloss ??
        'This plot needs a manual check before it can be included in an export.',
      sentence:
        presentation?.sentence ??
        'Plot screening record is missing; screening required.',
    };
  });

  const primaryLot = lotEvaluations[0];
  const primaryLotId = primaryLot?.lot.id ?? 'LOT-DEMO-A';

  return (
    <div className={styles.container}>
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>
            Lampung Barat, Indonesia &middot; Coffee smallholders &middot; EU deforestation rule
          </p>
          <h1 className={styles.title}>
            Check coffee plots against the EU Deforestation Regulation (EUDR)
          </h1>
          <p className={styles.lead}>
            JejakLahan is a checking tool for cooperatives and exporters who sell coffee to the EU,
            with field mappers capturing plot boundaries and buyers opening the shipment passport.
            It tests each smallholder plot against the EU Deforestation Regulation (EUDR), which
            applies from 30 December 2026, and turns the results into one evidence file per
            shipment. The EU buyer uses that file to fill in their Due Diligence Statement (DDS).
          </p>
        </div>

        <div className={styles.heroActions}>
          <Link href="/map" className={styles.primaryCta}>
            See the plots on a map
          </Link>
          <Link href="/lots" className={styles.secondaryCta}>
            Shipments ({lotEvaluations.length})
          </Link>
        </div>
      </header>

      <nav className={styles.stepStrip} aria-label="Workflow steps">
        <Link href="/map" className={styles.stepCard}>
          <span className={styles.stepIndex}>01</span>
          <strong className={styles.stepTitle}>Screen a plot</strong>
          <span className={styles.stepDesc}>See each plot and its result</span>
        </Link>

        <Link href="/lots" className={styles.stepCard}>
          <span className={styles.stepIndex}>02</span>
          <strong className={styles.stepTitle}>Assemble a lot</strong>
          <span className={styles.stepDesc}>Check shipments and volume limits</span>
        </Link>

        <a
          href={`/api/export?lotId=${encodeURIComponent(primaryLotId)}`}
          download
          className={styles.stepCard}
        >
          <span className={styles.stepIndex}>03</span>
          <strong className={styles.stepTitle}>Export the EU file</strong>
          <span className={styles.stepDesc}>Download {primaryLotId} GeoJSON</span>
        </a>

        <Link href={`/passport/${encodeURIComponent(primaryLotId)}`} className={styles.stepCard}>
          <span className={styles.stepIndex}>04</span>
          <strong className={styles.stepTitle}>Share the passport</strong>
          <span className={styles.stepDesc}>Send the evidence page to your buyer</span>
        </Link>
      </nav>

      <PlotLedger tiles={tiles} rows={ledgerRows} />

      <footer className={styles.quickStrip} aria-label="Lot and compliance destinations">
        {primaryLot ? (
          <Link
            href={`/passport/${encodeURIComponent(primaryLot.lot.id)}`}
            className={styles.stripItem}
          >
            <div>
              <span className={styles.stripLabel}>Shipment passport</span>
              <strong className={styles.stripValue}>
                {primaryLot.lot.id} &middot;{' '}
                {primaryLot.status === 'READY' ? 'Ready to export' : 'Blocked'}
              </strong>
            </div>
            <span className={styles.stripArrow} aria-hidden="true">
              &rarr;
            </span>
          </Link>
        ) : null}

        <Link href="/lots" className={styles.stripItem}>
          <div>
            <span className={styles.stripLabel}>Volume limits and the EU export file</span>
            <strong className={styles.stripValue}>
              {lotEvaluations
                .map((item) => `${item.lot.id} (${item.status === 'READY' ? 'Ready' : 'Blocked'})`)
                .join(' · ')}
            </strong>
          </div>
          <span className={styles.stripArrow} aria-hidden="true">
            &rarr;
          </span>
        </Link>

        <Link href="/assist" className={styles.stripItem}>
          <div>
            <span className={styles.stripLabel}>Ask questions about the records</span>
            <strong className={styles.stripValue}>Open the assistant</strong>
          </div>
          <span className={styles.stripArrow} aria-hidden="true">
            &rarr;
          </span>
        </Link>
      </footer>
    </div>
  );
}
