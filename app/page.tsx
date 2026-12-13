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
      badgeLabel: greenStyle?.badgeLabel ?? 'Screened',
      symbol: greenStyle?.symbol ?? '✓',
      count: counts.greenCount,
      colorHex: greenStyle?.colorHex ?? '#155434',
      bgHex: greenStyle?.bgHex ?? '#e6f3ec',
      borderHex: greenStyle?.borderHex ?? '#9ac9b0',
      caption: 'No post-2020 loss detected',
    },
    {
      badgeLabel: yellowStyle?.badgeLabel ?? 'Review required',
      symbol: yellowStyle?.symbol ?? '!',
      count: counts.yellowCount,
      colorHex: yellowStyle?.colorHex ?? '#7a4b0b',
      bgHex: yellowStyle?.bgHex ?? '#fbf2dc',
      borderHex: yellowStyle?.borderHex ?? '#e4c17a',
      caption: 'Needs document or field check',
    },
    {
      badgeLabel: redStyle?.badgeLabel ?? 'Blocked',
      symbol: redStyle?.symbol ?? '×',
      count: counts.redCount,
      colorHex: redStyle?.colorHex ?? '#8d2420',
      bgHex: redStyle?.bgHex ?? '#fae8e6',
      borderHex: redStyle?.borderHex ?? '#e4a49f',
      caption: 'Post-2020 forest loss cutoff',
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
      badgeLabel: presentation?.badgeLabel ?? 'Review required',
      symbol: presentation?.symbol ?? '!',
      colorHex: presentation?.colorHex ?? '#7a4b0b',
      bgHex: presentation?.bgHex ?? '#fbf2dc',
      borderHex: presentation?.borderHex ?? '#e4c17a',
      sentence:
        presentation?.sentence ??
        'Plot screening record is missing; screening required.',
    };
  });

  const primaryLot = lotEvaluations[0];

  return (
    <div className={styles.container}>
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Lampung Barat · Smallholder Coffee EUDR Registry</p>
          <h1 className={styles.title}>Plot screening &amp; lot evidence</h1>
          <p className={styles.lead}>
            {counts.plotCount} smallholder plots evaluated against Hansen/UMD baseline and
            disturbance rules (R1&ndash;R5). The EU importer files the Due Diligence Statement
            (DDS); JejakLahan prepares verifiable plot evidence and EU-shaped GeoJSON.
          </p>
        </div>

        <div className={styles.heroActions}>
          <Link href="/map" className={styles.primaryCta}>
            Open satellite map
          </Link>
          <Link href="/lots" className={styles.secondaryCta}>
            Export lots ({lotEvaluations.length})
          </Link>
        </div>
      </header>

      <PlotLedger tiles={tiles} rows={ledgerRows} />

      <footer className={styles.quickStrip} aria-label="Lot and compliance destinations">
        {primaryLot ? (
          <Link
            href={`/passport/${encodeURIComponent(primaryLot.lot.id)}`}
            className={styles.stripItem}
          >
            <div>
              <span className={styles.stripLabel}>Public Lot Passport</span>
              <strong className={styles.stripValue}>
                {primaryLot.lot.id} &middot; {primaryLot.status}
              </strong>
            </div>
            <span className={styles.stripArrow} aria-hidden="true">
              &rarr;
            </span>
          </Link>
        ) : null}

        <Link href="/lots" className={styles.stripItem}>
          <div>
            <span className={styles.stripLabel}>Yield-Cap &amp; EU GeoJSON</span>
            <strong className={styles.stripValue}>
              {lotEvaluations.map((item) => `${item.lot.id} (${item.status})`).join(' · ')}
            </strong>
          </div>
          <span className={styles.stripArrow} aria-hidden="true">
            &rarr;
          </span>
        </Link>

        <Link href="/assist" className={styles.stripItem}>
          <div>
            <span className={styles.stripLabel}>Grounded Records Q&amp;A</span>
            <strong className={styles.stripValue}>Ask Compliance Assistant</strong>
          </div>
          <span className={styles.stripArrow} aria-hidden="true">
            &rarr;
          </span>
        </Link>
      </footer>
    </div>
  );
}
