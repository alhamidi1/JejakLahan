'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import styles from './PlotLedger.module.css';

export interface StatusTileItem {
  badgeLabel: string;
  symbol: string;
  count: number;
  colorHex: string;
  bgHex: string;
  borderHex: string;
  caption: string;
}

export interface PlotLedgerRow {
  id: string;
  name: string;
  farmName: string;
  areaHa: number;
  checkedAtFormatted: string;
  badgeLabel: string;
  symbol: string;
  colorHex: string;
  bgHex: string;
  borderHex: string;
  plainGloss?: string;
  sentence: string;
}

export interface PlotLedgerProps {
  tiles: StatusTileItem[];
  rows: PlotLedgerRow[];
}

export function PlotLedger({ tiles, rows }: PlotLedgerProps) {
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  const visibleRows = useMemo(() => {
    if (!activeFilter) return rows;
    return rows.filter((row) => row.badgeLabel === activeFilter);
  }, [rows, activeFilter]);

  return (
    <div className={styles.root}>
      <section aria-label="Screening status filter" className={styles.tilesGrid}>
        {tiles.map((tile) => {
          const isSelected = activeFilter === tile.badgeLabel;
          return (
            <button
              key={tile.badgeLabel}
              type="button"
              aria-pressed={isSelected}
              className={isSelected ? styles.tileActive : styles.tile}
              style={{
                borderColor: isSelected ? tile.colorHex : tile.borderHex,
                backgroundColor: tile.bgHex,
                color: tile.colorHex,
              }}
              onClick={() =>
                setActiveFilter((prev) => (prev === tile.badgeLabel ? null : tile.badgeLabel))
              }
            >
              <div className={styles.tileTop}>
                <span className={styles.tileLabelRow}>
                  <span className={styles.tileSymbol} aria-hidden="true">
                    {tile.symbol}
                  </span>
                  <span className={styles.tileLabel}>{tile.badgeLabel}</span>
                </span>
                <span className={styles.tileFilterHint}>
                  {isSelected ? 'Filtered' : 'Show only these'}
                </span>
              </div>
              <div className={styles.tileCountRow}>
                <span className={styles.tileCount}>{tile.count}</span>
                <span className={styles.tileCaption}>{tile.caption}</span>
              </div>
            </button>
          );
        })}
      </section>

      <section className={styles.ledgerSection} aria-label="Screened plots ledger">
        <div className={styles.ledgerHeader}>
          <div className={styles.ledgerTitleGroup}>
            <h2 className={styles.ledgerTitle}>Every plot and its result</h2>
            <span className={styles.demoTag}>Demo data</span>
          </div>

          <div className={styles.ledgerActions}>
            <span className={styles.showingCount}>
              {visibleRows.length} of {rows.length} plots
            </span>
            {activeFilter ? (
              <button
                type="button"
                className={styles.resetButton}
                onClick={() => setActiveFilter(null)}
              >
                Show all ({rows.length})
              </button>
            ) : null}
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Screened plots ledger table"
          className={styles.tableWrap}
        >
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Plot</th>
                <th>Farm</th>
                <th className={styles.numCol}>Size</th>
                <th>Result</th>
                <th>Why (the check, in one sentence)</th>
                <th>Last checked</th>
                <th className={styles.actionCol}>Open</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className={styles.plotCell}>
                    <span className={styles.plotId}>{row.id}</span>
                    <span className={styles.plotName}>{row.name}</span>
                  </th>
                  <td data-label="Farm">{row.farmName}</td>
                  <td data-label="Size" className={styles.numCell}>
                    {row.areaHa.toFixed(2)} ha
                  </td>
                  <td data-label="Result">
                    <span
                      className={styles.statusPill}
                      style={{
                        color: row.colorHex,
                        backgroundColor: row.bgHex,
                        borderColor: row.borderHex,
                      }}
                    >
                      <span aria-hidden="true">{row.symbol}</span>
                      <span>{row.badgeLabel}</span>
                    </span>
                  </td>
                  <td data-label="Why" className={styles.sentenceCell}>
                    {row.plainGloss ? <p className={styles.glossLine}>{row.plainGloss}</p> : null}
                    <span className={styles.techSentence}>{row.sentence}</span>
                  </td>
                  <td data-label="Last checked" className={styles.dateCell}>
                    {row.checkedAtFormatted}
                  </td>
                  <td data-label="Open" className={styles.actionCell}>
                    <Link
                      href={`/map?plot=${encodeURIComponent(row.id)}`}
                      className={styles.inspectLink}
                    >
                      Open &rarr;
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default PlotLedger;
